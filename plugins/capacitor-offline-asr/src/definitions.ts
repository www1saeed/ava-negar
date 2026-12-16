import type { PermissionState, PluginListenerHandle } from '@capacitor/core';

export interface MicrophonePermissionStatus {
  microphone: PermissionState;
}

export interface ModelOptions {
  /** File name below the plugin's model directory, e.g. `ggml-fa.bin`. */
  fileName: string;
}

export interface DownloadModelOptions extends ModelOptions {
  /** HTTPS URL of the model. Used once; inference never touches the network. */
  url: string;
  /** Expected SHA-256 (hex). The file is deleted when it does not match. */
  sha256?: string;
}

export interface ImportModelOptions extends ModelOptions {
  /** Absolute path or content:// URI of a model file already on the device. */
  sourcePath: string;
}

export interface ModelInfo {
  available: boolean;
  /** Absolute path of the model file when available. */
  path?: string;
  sizeBytes?: number;
}

export interface RecordingResult {
  /** Absolute path of the recorded WAV (16 kHz, mono, PCM 16-bit). */
  filePath: string;
  durationMs: number;
}

export interface TranscribeOptions extends ModelOptions {
  /** Absolute path of a WAV (16 kHz mono PCM16) or another audio file the plugin can decode. */
  filePath: string;
  /** BCP-47 language; Persian is `fa`. */
  language?: string;
  /** Number of CPU threads for inference. Default: plugin decides. */
  threads?: number;
}

export interface TranscribeResult {
  text: string;
  /** Inference time in milliseconds. */
  elapsedMs: number;
}

export interface DownloadProgressEvent {
  /** 0–100 */
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

export interface OfflineAsrPlugin {
  checkPermissions(): Promise<MicrophonePermissionStatus>;
  requestPermissions(): Promise<MicrophonePermissionStatus>;

  getModelInfo(options: ModelOptions): Promise<ModelInfo>;
  downloadModel(options: DownloadModelOptions): Promise<ModelInfo>;
  importModel(options: ImportModelOptions): Promise<ModelInfo>;
  deleteModel(options: ModelOptions): Promise<void>;

  startRecording(): Promise<void>;
  stopRecording(): Promise<RecordingResult>;

  transcribe(options: TranscribeOptions): Promise<TranscribeResult>;

  addListener(
    eventName: 'downloadProgress',
    listener: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
