import type { OfflineAsrPlugin } from 'capacitor-offline-asr';
import type {
  DownloadProgressCallback,
  FileTranscriptionResult,
  SpeechToTextEngine,
  TranscriptionResult,
} from '../../core/domain';

/** Which model the native plugin loads. Stored in `<app data>/models/<fileName>`. */
export interface AsrModelConfig {
  readonly fileName: string;
  /** One-time download source. Leave empty to require a manual import (pure offline install). */
  readonly url: string;
  readonly sha256?: string;
  readonly language: string;
}

/**
 * TODO(#8): final model choice. Placeholder: a multilingual whisper.cpp GGML model;
 * a Persian fine-tuned model (converted to GGML) will replace it.
 */
export const DEFAULT_ASR_MODEL: AsrModelConfig = {
  fileName: 'ggml-small-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
  language: 'fa',
};

/** SpeechToTextEngine on top of the local `capacitor-offline-asr` plugin. */
export class CapacitorWhisperAdapter implements SpeechToTextEngine {
  constructor(
    private readonly plugin: OfflineAsrPlugin,
    private readonly model: AsrModelConfig = DEFAULT_ASR_MODEL,
  ) {}

  async isModelDownloaded(): Promise<boolean> {
    const info = await this.plugin.getModelInfo({ fileName: this.model.fileName });
    return info.available;
  }

  async downloadModel(onProgress?: DownloadProgressCallback): Promise<void> {
    if (!this.model.url)
      throw new Error('No download URL configured; import the model file instead.');
    const handle = onProgress
      ? await this.plugin.addListener('downloadProgress', (e) => onProgress(e.percent))
      : undefined;
    try {
      await this.plugin.downloadModel({
        fileName: this.model.fileName,
        url: this.model.url,
        sha256: this.model.sha256,
      });
      onProgress?.(100);
    } finally {
      await handle?.remove();
    }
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
      fileName: this.model.fileName,
      filePath,
      language: this.model.language,
    });
    return { rawText: text.trim() };
  }
}
