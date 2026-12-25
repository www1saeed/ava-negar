import type { AsrModelSpec } from 'capacitor-offline-asr';
import {
  type DownloadProgressCallback,
  type FileTranscriptionResult,
  SpeechError,
  type SpeechErrorCode,
  type LevelCallback,
  type SpeechToTextEngine,
  type SpokenAudio,
  type TranscriptionOptions,
  type TranscriptionResult,
  type WordTime,
  wordTimes,
} from '../../core/domain';
import type { CatalogModelManager } from './catalog-model-manager';
import { pcmWav } from './wasm/pcm-wav';
import {
  type AudioCapture,
  type RecordedAudio,
  decodeToPcm16k,
  splitAtPauses,
  startMicrophoneCapture,
} from './wasm/pcm-audio';
import { SherpaWorkerClient } from './wasm/sherpa-worker-client';
import { raiseLevel } from './wasm/raise-level';
import { HotwordSpecs } from './hotwords';
import { toSpeechError } from './speech-errors';

/** Browser audio input; replaced in tests. */
export interface WasmAudio {
  decode(bytes: ArrayBuffer): Promise<Float32Array>;
  startCapture(onLevel?: LevelCallback, onInterrupted?: () => void): Promise<AudioCapture>;
  /** Reads a picked file (a `blob:` URL from the web file picker). */
  read(uri: string): Promise<ArrayBuffer>;
}

export const browserAudio: WasmAudio = {
  decode: decodeToPcm16k,
  startCapture: startMicrophoneCapture,
  read: async (uri) => (await fetch(uri)).arrayBuffer(),
};

/**
 * SpeechToTextEngine in the browser: sherpa-onnx compiled to WebAssembly, running in a worker
 * (public/asr/sherpa-worker.js) with the model the user chose and stored in OPFS. Same models
 * and same results as the native engine; everything stays on the device.
 */
export class WasmSherpaOnnxAdapter implements SpeechToTextEngine {
  private capture: AudioCapture | null = null;
  /** Recorded, but not text yet: in memory only, it ends with the page. */
  private kept: RecordedAudio[] = [];
  private readonly hotwordSpecs: HotwordSpecs;

  constructor(
    private readonly models: CatalogModelManager,
    private readonly worker = new SherpaWorkerClient(),
    private readonly audio: WasmAudio = browserAudio,
  ) {
    this.hotwordSpecs = new HotwordSpecs(models);
  }

  async isModelDownloaded(): Promise<boolean> {
    const installed = await this.engineModelInstalled();
    if (installed) this.warmUp();
    return installed;
  }

  async downloadModel(onProgress?: DownloadProgressCallback, signal?: AbortSignal): Promise<void> {
    await this.models.download(this.models.activeModelId(), onProgress, signal);
    this.warmUp();
  }

  async startRecording(onLevel?: LevelCallback, onInterrupted?: () => void): Promise<void> {
    if (this.capture) throw new Error('Recording is already running.');
    await this.assertModel();
    this.capture = await coded('MIC_UNAVAILABLE', () =>
      this.audio.startCapture(onLevel, onInterrupted),
    );
  }

  async discardRecording(): Promise<void> {
    const capture = this.capture;
    this.capture = null;
    // Whatever fails here belongs to audio nobody wants; the microphone is free either way.
    await capture?.stop().catch(() => undefined);
  }

  async stopAndTranscribe(options?: TranscriptionOptions): Promise<TranscriptionResult> {
    const capture = this.capture;
    if (!capture) throw new Error('No recording is running.');
    this.capture = null;
    const recorded = await coded('RECORDING_FAILED', () => capture.stop());
    // Stopped before the browser delivered anything.
    if (!recorded.bytes.byteLength) throw new SpeechError('NO_SPEECH');
    this.kept.push(recorded);
    return this.transcribeKept(recorded, options);
  }

  keptRecordings(): number {
    return this.kept.length;
  }

  async transcribeKeptRecording(options?: TranscriptionOptions): Promise<TranscriptionResult> {
    if (!this.kept.length) throw new Error('No recording is kept.');
    return this.transcribeKept(this.kept[0], options);
  }

  async dropKeptRecording(): Promise<void> {
    this.kept.shift();
  }

  /** The recording is let go only once it is text. */
  private async transcribeKept(
    recorded: RecordedAudio,
    options?: TranscriptionOptions,
  ): Promise<TranscriptionResult> {
    const { bytes, durationMs, interrupted } = recorded;
    // A copy: decoding takes the buffer away.
    const text = await this.transcribeBytes(bytes.slice(0), 'TRANSCRIBE_FAILED', options);
    this.kept = this.kept.filter((r) => r !== recorded);
    return { ...text, durationMs, interrupted };
  }

  async transcribeAudioFile(
    filePath: string,
    options?: TranscriptionOptions,
  ): Promise<FileTranscriptionResult> {
    if (!filePath) throw new Error('filePath is empty.');
    await this.assertModel();
    const bytes = await coded('AUDIO_UNSUPPORTED', () => this.audio.read(filePath));
    return this.transcribeBytes(bytes, 'AUDIO_UNSUPPORTED', options);
  }

  private async transcribeBytes(
    bytes: ArrayBuffer,
    unreadable: SpeechErrorCode,
    { onProgress, signal, keepAudio }: TranscriptionOptions = {},
  ): Promise<FileTranscriptionResult> {
    const samples = await coded(unreadable, () => this.audio.decode(bytes));
    await coded('MODEL_LOAD_FAILED', () => this.loadModel());
    const texts: string[] = [];
    let words: (WordTime | null)[] = [];
    let done = 0;
    for (const piece of splitAtPauses(samples)) {
      signal?.throwIfAborted();
      const startMs = done / 16;
      // Before the worker takes the piece away.
      done += piece.length;
      raiseLevel(piece);
      const { text, tokens, times } = await coded('TRANSCRIBE_FAILED', () =>
        this.worker.transcribe(piece),
      );
      if (text) {
        texts.push(text);
        words = [...words, ...wordTimes(text, tokens, times, startMs)];
      }
      if (done === samples.length) break; // Complete, even if cancelled meanwhile.
      onProgress?.({
        rawText: texts.join(' '),
        words,
        percent: Math.round((done / samples.length) * 100),
      });
    }
    // Without word times (Whisper) nothing could be found in it.
    const audio = keepAudio && words.some(Boolean) ? spokenAudio(samples) : undefined;
    return { rawText: texts.join(' '), words, ...(audio ? { audio } : {}) };
  }

  /**
   * Loads the engine's model. If that fails because a stand-in's files were deleted meanwhile (by
   * another page that installed its successor), it loads the model that is on the device now.
   */
  private async loadModel(): Promise<void> {
    const attempted = await this.loadableSpec();
    try {
      await this.worker.load(attempted);
    } catch (e) {
      await this.models.recheckStandIn();
      if (this.models.engineModelId() === attempted.id) throw e;
      await this.worker.load(await this.loadableSpec());
    }
  }

  /** The active spec with hotwords only while their vocabulary is on the device. */
  private loadableSpec(): Promise<AsrModelSpec> {
    return this.hotwordSpecs.resolve(this.models.activeSpec());
  }

  private async assertModel(): Promise<void> {
    if (!(await this.engineModelInstalled())) {
      throw new SpeechError('MODEL_MISSING', 'The speech model is not downloaded yet.');
    }
  }

  /** The engine's model is on the device; a stand-in another page deleted is looked up again. */
  private async engineModelInstalled(): Promise<boolean> {
    if ((await this.models.state(this.models.engineModelId())).installed) return true;
    await this.models.recheckStandIn();
    return (await this.models.state(this.models.engineModelId())).installed;
  }

  /** Loads the model in the background so the first transcription does not wait for it. */
  private warmUp(): void {
    this.loadableSpec()
      .then((spec) => this.worker.load(spec))
      .catch(() => {
        // A failed warm-up shows up again (with its error) on the first transcription.
      });
  }
}

/** In the memory of the page, so it ends with it at the latest. */
function spokenAudio(samples: Float32Array): SpokenAudio | undefined {
  try {
    const url = URL.createObjectURL(pcmWav(samples));
    return { url, release: () => URL.revokeObjectURL(url) };
  } catch (e) {
    console.warn(e); // No memory for it: the text matters more.
    return undefined;
  }
}

/** Runs one step; its failure gets `code`, unless the error says more. */
async function coded<T>(code: SpeechErrorCode, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (e) {
    throw toSpeechError(e, code);
  }
}
