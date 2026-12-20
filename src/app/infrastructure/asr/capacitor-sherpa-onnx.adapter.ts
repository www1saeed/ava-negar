import type { AsrModelSpec, OfflineAsrPlugin } from 'capacitor-offline-asr';
import type {
  DownloadProgressCallback,
  FileTranscriptionResult,
  SpeechToTextEngine,
  TranscriptionResult,
} from '../../core/domain';
import { DEFAULT_ASR_MODEL } from './asr-models';
import { cancellableDownload } from './capacitor-speech-model-manager';

/**
 * SpeechToTextEngine on top of the local `capacitor-offline-asr` plugin (sherpa-onnx).
 * Runs Persian NeMo CTC or Whisper models, depending on the [AsrModelSpec].
 * Pass a function to follow the model chosen in the settings.
 */
export class CapacitorSherpaOnnxAdapter implements SpeechToTextEngine {
  private readonly spec: () => AsrModelSpec;

  constructor(
    private readonly plugin: OfflineAsrPlugin,
    model: AsrModelSpec | (() => AsrModelSpec) = DEFAULT_ASR_MODEL,
    private readonly threads = 2,
    /** Fetches optional model files (the hotwords vocabulary) an installed model lacks. */
    private readonly completeOptionalFiles: (modelId: string) => Promise<void> = () =>
      Promise.resolve(),
  ) {
    this.spec = typeof model === 'function' ? model : () => model;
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

  async startRecording(): Promise<void> {
    const { microphone } = await this.plugin.requestPermissions();
    if (microphone !== 'granted') throw new Error('Microphone permission denied.');
    await this.plugin.startRecording();
  }

  async stopAndTranscribe(): Promise<TranscriptionResult> {
    const { filePath, durationMs } = await this.plugin.stopRecording();
    const { rawText } = await this.transcribeAudioFile(filePath);
    return { rawText, durationMs };
  }

  async transcribeAudioFile(filePath: string): Promise<FileTranscriptionResult> {
    const { text } = await this.plugin.transcribe({
      model: await this.loadableModel(),
      filePath,
      threads: this.threads,
    });
    return { rawText: text.trim() };
  }

  /**
   * The active spec, after fetching the hotwords vocabulary if the model lacks it. Offline or on
   * failure the plugin simply decodes without hotwords.
   */
  private async loadableModel(): Promise<AsrModelSpec> {
    const model = this.model;
    if (model.hotwords?.length) await this.completeOptionalFiles(model.id).catch(() => undefined);
    return model;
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
