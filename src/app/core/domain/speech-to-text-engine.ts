/**
 * Port: on-device speech recognition.
 *
 * Pure TypeScript – no Angular, no Capacitor. Adapters in `infrastructure/asr`
 * implement it (mock for browser/tests, native plugin for Android/iOS).
 */
export interface TranscriptionResult {
  /** Text exactly as the recognizer produced it (before Negar/Virastar). */
  readonly rawText: string;
  /** Length of the recorded audio in milliseconds. */
  readonly durationMs: number;
}

export interface FileTranscriptionResult {
  readonly rawText: string;
}

export type DownloadProgressCallback = (percent: number) => void;

export interface SpeechToTextEngine {
  /** True when the local Persian model is present and usable. */
  isModelDownloaded(): Promise<boolean>;
  /**
   * One-time model download. `percent` goes from 0 to 100. Aborting `signal` stops it, removes the
   * partial files and rejects with a {@link DownloadCancelledError}.
   */
  downloadModel(onProgress?: DownloadProgressCallback, signal?: AbortSignal): Promise<void>;
  /** Starts recording 16 kHz mono audio from the microphone. */
  startRecording(): Promise<void>;
  /** Stops recording and transcribes the audio locally. */
  stopAndTranscribe(): Promise<TranscriptionResult>;
  /** Transcribes an existing audio file (WAV/M4A) locally. */
  transcribeAudioFile(filePath: string): Promise<FileTranscriptionResult>;
}
