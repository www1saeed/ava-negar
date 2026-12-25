import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import type { AsrModelSpec, OfflineAsrPlugin, RecordingResult } from 'capacitor-offline-asr';
import {
  type DownloadProgressCallback,
  type FileTranscriptionResult,
  type LevelCallback,
  SpeechError,
  type SpokenAudio,
  type SpeechToTextEngine,
  type TranscriptionOptions,
  type TranscriptionResult,
  type WordTime,
  wordTimes,
} from '../../core/domain';
import { DEFAULT_ASR_MODEL } from './asr-models';
import { cancellableDownload } from './capacitor-speech-model-manager';
import { toSpeechError } from './speech-errors';
import { HotwordSpecs, type OptionalModelFiles } from './hotwords';

const NO_OPTIONAL_FILES: OptionalModelFiles = {
  hasOptionalFiles: () => Promise.resolve(false),
  completeOptionalFiles: () => Promise.resolve(),
};

/**
 * SpeechToTextEngine on top of the local `capacitor-offline-asr` plugin (sherpa-onnx).
 * Runs Persian NeMo CTC or Whisper models, depending on the [AsrModelSpec].
 * Pass a function to follow the model chosen in the settings.
 */
export class CapacitorSherpaOnnxAdapter implements SpeechToTextEngine {
  private readonly spec: () => AsrModelSpec;
  private readonly hotwordSpecs: HotwordSpecs;
  /** Recorded, but not text yet: files in the app's cache. */
  private kept: RecordingResult[] = [];
  private restored: Promise<void> | undefined;
  /** For the running recording. */
  private listeners: PluginListenerHandle[] = [];

  constructor(
    private readonly plugin: OfflineAsrPlugin,
    model: AsrModelSpec | (() => AsrModelSpec) = DEFAULT_ASR_MODEL,
    private readonly threads = 2,
    /** Where the hotwords vocabulary is checked and fetched; without it, hotwords stay off. */
    optionalFiles: OptionalModelFiles = NO_OPTIONAL_FILES,
  ) {
    this.spec = typeof model === 'function' ? model : () => model;
    this.hotwordSpecs = new HotwordSpecs(optionalFiles);
  }

  private get model(): AsrModelSpec {
    return this.spec();
  }

  async isModelDownloaded(): Promise<boolean> {
    const info = await this.plugin.getModelInfo({ model: this.model });
    if (info.available) this.warmUp();
    return info.available;
  }

  async downloadModel(onProgress?: DownloadProgressCallback, signal?: AbortSignal): Promise<void> {
    const model = this.model;
    const handle = onProgress
      ? await this.plugin.addListener('downloadProgress', (e) => {
          if (e.modelId === model.id) onProgress(e.percent);
        })
      : undefined;
    try {
      await cancellableDownload(this.plugin, model.id, signal, () =>
        this.plugin.downloadModel({ model }),
      );
      onProgress?.(100);
    } finally {
      await handle?.remove();
    }
    this.warmUp();
  }

  async startRecording(onLevel?: LevelCallback, onInterrupted?: () => void): Promise<void> {
    const { microphone } = await this.plugin.requestPermissions();
    if (microphone !== 'granted') {
      throw new SpeechError('MIC_DENIED', 'Microphone permission denied.');
    }
    if (onLevel) {
      this.listeners.push(await this.plugin.addListener('recordingLevel', (e) => onLevel(e.rms)));
    }
    if (onInterrupted) {
      this.listeners.push(await this.plugin.addListener('recordingInterrupted', onInterrupted));
    }
    // Known first: starting deletes every recording it is not told to keep.
    await this.restoreRecordings();
    try {
      await this.plugin.startRecording({ keep: this.kept.map((r) => r.filePath) });
    } catch (e) {
      this.stopListening();
      throw toSpeechError(e, 'MIC_UNAVAILABLE');
    }
  }

  async discardRecording(): Promise<void> {
    this.stopListening();
    await this.plugin.discardRecording();
  }

  private stopListening(): void {
    for (const listener of this.listeners) listener.remove().catch(() => undefined);
    this.listeners = [];
  }

  async stopAndTranscribe(options?: TranscriptionOptions): Promise<TranscriptionResult> {
    this.stopListening();
    const recorded = await this.plugin.stopRecording().catch((e: unknown) => {
      throw toSpeechError(e, 'RECORDING_FAILED');
    });
    this.kept.push(recorded);
    return this.transcribeKept(recorded, options);
  }

  /** Recordings of an earlier run that never became text, e.g. because Android ended the app. */
  restoreRecordings(): Promise<void> {
    return (this.restored ??= this.plugin.getRecordings().then(
      ({ recordings }) => {
        this.kept = [...recordings, ...this.kept];
      },
      (e: unknown) => {
        console.warn(e);
        this.restored = undefined; // Asked again before the next recording.
      },
    ));
  }

  keptRecordings(): number {
    return this.kept.length;
  }

  async transcribeKeptRecording(options?: TranscriptionOptions): Promise<TranscriptionResult> {
    if (!this.kept.length) throw new Error('No recording is kept.');
    return this.transcribeKept(this.kept[0], options);
  }

  async dropKeptRecording(): Promise<void> {
    const dropped = this.kept.shift();
    if (dropped) await this.plugin.deleteRecording({ filePath: dropped.filePath });
  }

  /** The recording is let go only once it is text, or when another try cannot help. */
  private async transcribeKept(
    recorded: RecordingResult,
    options?: TranscriptionOptions,
  ): Promise<TranscriptionResult> {
    const { filePath, durationMs, interrupted } = recorded;
    // Deleted only here, once the text has arrived: a conversion can outlive the page.
    const letGo = async () => {
      this.kept = this.kept.filter((r) => r !== recorded);
      await this.plugin.deleteRecording({ filePath }).catch(() => undefined);
    };
    try {
      const text = await this.transcribeAudioFile(filePath, { ...options, keepAudio: false });
      const audio =
        options?.keepAudio && text.rawText ? await this.keepToHear(filePath) : undefined;
      await letGo();
      return { ...text, durationMs, interrupted, ...(audio ? { audio } : {}) };
    } catch (e) {
      // Nothing in it, or the system has cleared the cache.
      const code = e instanceof SpeechError ? e.code : null;
      if (code === 'NO_SPEECH' || code === 'AUDIO_MISSING') await letGo();
      throw e;
    }
  }

  /**
   * Moves a recording that is text now out of those offered again; the next start of the app
   * deletes it, if it was not released before.
   */
  private async keepToHear(filePath: string): Promise<SpokenAudio | undefined> {
    try {
      const kept = await this.plugin.keepRecording({ filePath });
      return {
        url: Capacitor.convertFileSrc(kept.filePath),
        release: () => void this.plugin.deleteRecording(kept).catch(() => undefined),
      };
    } catch (e) {
      console.warn(e); // The text matters more; the words just cannot be heard.
      return undefined;
    }
  }

  async transcribeAudioFile(
    filePath: string,
    { onProgress, signal, keepAudio }: TranscriptionOptions = {},
  ): Promise<FileTranscriptionResult> {
    const model = await this.loadableModel();
    const texts: string[] = [];
    let words: (WordTime | null)[] = [];
    let reported = false;
    const listener =
      onProgress &&
      (await this.plugin.addListener(
        'transcriptionProgress',
        ({ text, tokens, times, audioMs, totalMs }) => {
          if (text) {
            texts.push(text);
            words = [...words, ...wordTimes(text, tokens, times)];
          }
          // Short audio, a single piece: the whole text follows at once. Later pieces always count,
          // as the length in the header can be too short.
          const first = !reported;
          reported = true;
          if (first && totalMs && audioMs > totalMs - 500) return;
          const percent = totalMs ? Math.min(100, Math.round((audioMs / totalMs) * 100)) : null;
          onProgress({ rawText: texts.join(' '), words, percent });
        },
      ));
    const cancel = () => void this.plugin.cancelTranscription().catch(() => undefined);
    signal?.addEventListener('abort', cancel);
    try {
      signal?.throwIfAborted();
      const result = await this.plugin.transcribe({ model, filePath, threads: this.threads });
      const rawText = result.text.trim();
      return {
        rawText,
        // Piece by piece, one that does not match its tokens leaves the others their times.
        words:
          texts.join(' ') === rawText ? words : wordTimes(rawText, result.tokens, result.times),
        // The user's own file: played from where it is, never deleted.
        ...(keepAudio
          ? { audio: { url: Capacitor.convertFileSrc(filePath), release: () => undefined } }
          : {}),
      };
    } catch (e) {
      throw toSpeechError(e, 'TRANSCRIBE_FAILED');
    } finally {
      signal?.removeEventListener('abort', cancel);
      listener?.remove().catch(() => undefined);
    }
  }

  /** The active spec with hotwords only while their vocabulary is on the device. */
  private loadableModel(): Promise<AsrModelSpec> {
    return this.hotwordSpecs.resolve(this.model);
  }

  /** Loads the model in the background so the first transcription does not wait for it. */
  private warmUp(): void {
    this.loadableModel()
      .then((model) => this.plugin.loadModel({ model, threads: this.threads }))
      .catch(() => {
        // A failed warm-up shows up again (with its error) on the first transcription.
      });
  }
}
