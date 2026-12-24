import type { PluginListenerHandle } from '@capacitor/core';
import type { AsrModelSpec, OfflineAsrPlugin } from 'capacitor-offline-asr';
import {
  type DownloadProgressCallback,
  type FileTranscriptionResult,
  type LevelCallback,
  SpeechError,
  type SpeechToTextEngine,
  type TranscriptionResult,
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
  private levels: PluginListenerHandle | undefined;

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

  async startRecording(onLevel?: LevelCallback): Promise<void> {
    const { microphone } = await this.plugin.requestPermissions();
    if (microphone !== 'granted') {
      throw new SpeechError('MIC_DENIED', 'Microphone permission denied.');
    }
    if (onLevel) {
      this.levels = await this.plugin.addListener('recordingLevel', (e) => onLevel(e.rms));
    }
    try {
      await this.plugin.startRecording();
    } catch (e) {
      this.stopLevels();
      throw toSpeechError(e, 'MIC_UNAVAILABLE');
    }
  }

  async discardRecording(): Promise<void> {
    this.stopLevels();
    await this.plugin.discardRecording();
  }

  private stopLevels(): void {
    this.levels?.remove().catch(() => undefined);
    this.levels = undefined;
  }

  async stopAndTranscribe(): Promise<TranscriptionResult> {
    this.stopLevels();
    const { filePath, durationMs } = await this.plugin.stopRecording().catch((e: unknown) => {
      throw toSpeechError(e, 'RECORDING_FAILED');
    });
    const { rawText } = await this.transcribeAudioFile(filePath);
    return { rawText, durationMs };
  }

  async transcribeAudioFile(filePath: string): Promise<FileTranscriptionResult> {
    const model = await this.loadableModel();
    try {
      const { text } = await this.plugin.transcribe({ model, filePath, threads: this.threads });
      return { rawText: text.trim() };
    } catch (e) {
      throw toSpeechError(e, 'TRANSCRIBE_FAILED');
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
