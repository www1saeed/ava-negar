import type { SpokenAudio, WordTime } from './word-times';

/**
 * Port: on-device speech recognition.
 *
 * Pure TypeScript – no Angular, no Capacitor. Adapters in `infrastructure/asr`
 * implement it (mock for browser/tests, native plugin for Android/iOS).
 */
export interface TranscriptionResult {
  /** Text exactly as the recognizer produced it (before Negar/Virastar). */
  readonly rawText: string;
  /** When each word of `rawText` was spoken, null where unknown. */
  readonly words?: readonly (WordTime | null)[];
  /** What was heard, if asked for ({@link TranscriptionOptions.keepAudio}). */
  readonly audio?: SpokenAudio;
  /** Length of the recorded audio in milliseconds. */
  readonly durationMs: number;
  /** The recording ended early (e.g. the microphone was lost); the text is what came before. */
  readonly interrupted?: boolean;
}

export interface FileTranscriptionResult {
  readonly rawText: string;
  readonly words?: readonly (WordTime | null)[];
  readonly audio?: SpokenAudio;
}

export type DownloadProgressCallback = (percent: number) => void;

/** Loudness of the last moment of a recording (root mean square, 0 to 1), several times a second. */
export type LevelCallback = (rms: number) => void;

/** How far a longer transcription is, after each piece of at most 28 s. */
export interface TranscriptionProgress {
  /** The text of all pieces so far. */
  readonly rawText: string;
  readonly words?: readonly (WordTime | null)[];
  /** 0 to 100, null where the length of the audio is unknown. */
  readonly percent: number | null;
}

export interface TranscriptionOptions {
  /** Not called for the last piece where that is known. */
  readonly onProgress?: (progress: TranscriptionProgress) => void;
  /** Aborting ends the work after the current piece at the latest, and the promise rejects. */
  readonly signal?: AbortSignal;
  /** Keep the audio playable after it became text, where possible, until the caller releases it. */
  readonly keepAudio?: boolean;
}

export interface SpeechToTextEngine {
  /** True when the local Persian model is present and usable. */
  isModelDownloaded(): Promise<boolean>;
  /**
   * One-time model download. `percent` goes from 0 to 100. Aborting `signal` stops it, removes the
   * partial files and rejects with a {@link DownloadCancelledError}.
   */
  downloadModel(onProgress?: DownloadProgressCallback, signal?: AbortSignal): Promise<void>;
  /**
   * Starts recording 16 kHz mono audio from the microphone. `onLevel` is never called where the
   * device offers no level. `onInterrupted`: nothing is recorded any more (e.g. the microphone was
   * unplugged); `stopAndTranscribe` then delivers what came before.
   */
  startRecording(onLevel?: LevelCallback, onInterrupted?: () => void): Promise<void>;
  /** Ends the recording and throws it away; does nothing when none is running. */
  discardRecording(): Promise<void>;
  /**
   * Stops recording and transcribes the audio locally. If that fails, the recording is kept (see
   * {@link keptRecordings}).
   */
  stopAndTranscribe(options?: TranscriptionOptions): Promise<TranscriptionResult>;
  /** How many recordings are there that could not be transcribed. */
  keptRecordings(): number;
  /** Adds the recordings an earlier run of the app left behind, where they outlive it. */
  restoreRecordings?(): Promise<void>;
  /** Transcribes the oldest kept recording once more; it stays if that fails again. */
  transcribeKeptRecording(options?: TranscriptionOptions): Promise<TranscriptionResult>;
  /** Throws the oldest kept recording away. */
  dropKeptRecording(): Promise<void>;
  /** Transcribes an existing audio file (WAV/M4A) locally. */
  transcribeAudioFile(
    filePath: string,
    options?: TranscriptionOptions,
  ): Promise<FileTranscriptionResult>;
}

/**
 * What the editor shows where the recognizer could not write a word: a model without digits in its
 * vocabulary (Shenava 115M) writes `<unk>` for many numbers.
 */
export const RECOGNIZER_GAP = '…';

/**
 * Stands for a gap while a transcript is cleaned up: a private-use character, so it cannot come
 * from the recognizer or the user, and Negar and the suggestions leave it alone. Same length as
 * {@link RECOGNIZER_GAP}, so swapping one for the other moves nothing.
 */
export const GAP_SLOT = '\uE000';

/**
 * The recognizer's `<unk>` tokens as `gap` ({@link RECOGNIZER_GAP} by default), set apart by spaces
 * like a word.
 */
export function fillGaps(text: string, gap: string = RECOGNIZER_GAP): string {
  if (!text.includes('<unk>')) return text;
  return text
    .split(/[ \t]*(?:<unk>[ \t]*)+/u)
    .join(` ${gap} `)
    .replace(/^ | $/gu, '');
}
