import type { PermissionState, PluginListenerHandle } from '@capacitor/core';

export interface MicrophonePermissionStatus {
  microphone: PermissionState;
}

/** sherpa-onnx model families the plugin can load. */
export type AsrModelType = 'nemo_ctc' | 'nemo_transducer' | 'whisper';

/**
 * What a file is for:
 * - nemo_ctc: `model` + `tokens`
 * - nemo_transducer: `encoder` + `decoder` + `joiner` + `tokens`, optionally `bpeVocab` (the
 *   model's SentencePiece vocabulary, needed for hotwords)
 * - whisper: `encoder` + `decoder` + `tokens`
 */
export type AsrModelFileRole = 'model' | 'encoder' | 'decoder' | 'joiner' | 'tokens' | 'bpeVocab';

export interface AsrModelFile {
  role: AsrModelFileRole;
  /** File name inside the model directory. No path separators. */
  fileName: string;
  /** HTTPS source for the one-time download. */
  url: string;
  /** Expected SHA-256 (hex). The file is deleted when it does not match. */
  sha256?: string;
  /** Expected size in bytes; used for progress and to skip complete files. */
  sizeBytes?: number;
}

/** A model as a set of files, stored in `<filesDir>/models/<id>/`. */
export interface AsrModelSpec {
  /** Directory name, e.g. `fa-shenava-koochik-int8`. Letters, digits, `.`, `-`, `_`. */
  id: string;
  type: AsrModelType;
  /** Whisper language code (`fa`); ignored by monolingual models. */
  language?: string;
  files: AsrModelFile[];
  /**
   * Terms and phrases to favour, one per entry, already normalized. Only for `nemo_transducer`
   * models with a `bpeVocab` file. Non-empty switches decoding to modified beam search, which is
   * several times slower; the recognizer is rebuilt when the list changes.
   */
  hotwords?: string[];
  /** Boost per hotword token. Default 4. */
  hotwordsScore?: number;
}

export interface ModelOptions {
  model: AsrModelSpec;
}

export interface ImportModelOptions extends ModelOptions {
  /**
   * Folder that contains the model files (same file names as in the spec): an absolute path or
   * a `content://` tree URI. Omit it to let the user pick the folder in the system dialog.
   */
  sourcePath?: string;
}

export interface ImportModelResult extends ModelInfo {
  /** True when the user closed the folder picker. */
  cancelled: boolean;
}

export interface ModelInfo {
  /** True when every file of the spec is present (and complete, if sizes are known). */
  available: boolean;
  /** Absolute path of the model directory. */
  path: string;
  /** Bytes already on the device. */
  sizeBytes: number;
  /** Every optional file (the hotwords vocabulary) is present with its exact size. */
  optionalComplete?: boolean;
}

export interface RecordingResult {
  /** Absolute path of the recorded WAV (16 kHz, mono, PCM 16-bit). */
  filePath: string;
  durationMs: number;
  /** The recording ended early by an error; the file holds what came before. */
  interrupted?: boolean;
}

export interface TranscribeOptions extends ModelOptions {
  /**
   * Absolute file path or `content://` URI (from {@link OfflineAsrPlugin.pickAudioFile}).
   * WAV, M4A/AAC, MP3, OGG/Opus, FLAC, … – anything Android's MediaCodec decodes.
   * Converted to 16 kHz mono and cut at sentence pauses. At most 6 hours.
   */
  filePath: string;
  /** CPU threads for inference. Default: 2. */
  threads?: number;
}

/** A piece of at most 28 s is text. */
export interface TranscriptionProgressEvent {
  /** Only this piece. */
  text: string;
  /** As in {@link TranscribeResult}, also from the start of the audio. */
  tokens?: string[];
  times?: number[];
  /** Audio converted so far. */
  audioMs: number;
  /** From the header of the file, where it has one. */
  totalMs?: number;
}

export interface TranscribeResult {
  text: string;
  /** The recognizer's tokens; a leading space starts a word. */
  tokens?: string[];
  /** Where each token begins, in ms from the start of the audio. Empty for Whisper. */
  times?: number[];
  /** Inference time in milliseconds (model loading excluded). */
  elapsedMs: number;
  /** Audio length in milliseconds. */
  audioMs: number;
}

export interface PickAudioFileResult {
  /** True when the user closed the picker without choosing a file. */
  cancelled: boolean;
  /** `content://` URI on Android, `blob:` URL on the web. Pass it to `transcribe` as `filePath`. */
  uri?: string;
  /** Display name, e.g. `voice-note.m4a`. */
  name?: string;
  mimeType?: string;
  sizeBytes?: number;
}

/** Emitted while a model is downloaded or imported. */
export interface DownloadProgressEvent {
  modelId: string;
  /** 0–100 over all files of the model. */
  percent: number;
  receivedBytes: number;
  totalBytes: number;
}

/** Emitted ten times a second while recording. */
export interface RecordingLevelEvent {
  /** Root mean square of the last 100 ms, 0 to 1. */
  rms: number;
}

export interface OfflineAsrPlugin {
  checkPermissions(): Promise<MicrophonePermissionStatus>;
  requestPermissions(): Promise<MicrophonePermissionStatus>;

  getModelInfo(options: ModelOptions): Promise<ModelInfo>;
  /**
   * Downloads missing files (resumes partial ones) and verifies checksums. Rejects with the code
   * `DOWNLOAD_RUNNING` while a download of the same model runs, and `CANCELLED` after
   * `cancelDownload`.
   */
  downloadModel(options: ModelOptions): Promise<ModelInfo>;
  /** Copies the model from a folder on the device (offline install). Verifies size and SHA-256. */
  importModel(options: ImportModelOptions): Promise<ImportModelResult>;
  /**
   * Stops a running `downloadModel` of this model and deletes its partial files; that call then
   * rejects with the code `CANCELLED`. Does nothing when no download of the model runs.
   */
  cancelDownload(options: { modelId: string }): Promise<void>;
  deleteModel(options: { modelId: string }): Promise<void>;
  /** Optional warm-up: loads the model into memory so the first transcription is fast. */
  loadModel(options: ModelOptions & { threads?: number }): Promise<void>;

  /** Recordings an earlier run of the app left behind, oldest first; none while recording. */
  getRecordings(): Promise<{ recordings: RecordingResult[] }>;
  /**
   * Keeps a recording that is text now for listening: it is no longer offered by `getRecordings`,
   * which deletes it when the page starts again. `deleteRecording` takes the returned path.
   */
  keepRecording(options: { filePath: string }): Promise<{ filePath: string }>;
  /** Deletes earlier recordings, except those at `keep`. */
  startRecording(options?: { keep?: string[] }): Promise<void>;
  /** Deletes a recording once its text has arrived or the user discards it. */
  deleteRecording(options: { filePath: string }): Promise<void>;
  stopRecording(): Promise<RecordingResult>;
  /** Ends the recording and deletes it; does nothing when none is running. */
  discardRecording(): Promise<void>;

  transcribe(options: TranscribeOptions): Promise<TranscribeResult>;
  /** Ends the running `transcribe` after the current piece; it rejects with `CANCELLED`. */
  cancelTranscription(): Promise<void>;

  /**
   * The next audio file another app has shared, `cancelled` if there is none. Read access lasts as
   * long as the app stays open.
   */
  takeSharedAudio(): Promise<PickAudioFileResult>;
  /** Opens the system picker for one audio file. Read access lasts for this app session. */
  pickAudioFile(): Promise<PickAudioFileResult>;

  addListener(
    eventName: 'downloadProgress',
    listener: (event: DownloadProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'recordingLevel',
    listener: (event: RecordingLevelEvent) => void,
  ): Promise<PluginListenerHandle>;
  /**
   * The running recording has failed, or the user ended it in the notification; `stopRecording`
   * delivers what was recorded.
   */
  addListener(
    eventName: 'recordingInterrupted',
    listener: () => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'transcriptionProgress',
    listener: (event: TranscriptionProgressEvent) => void,
  ): Promise<PluginListenerHandle>;
  /** Another app has shared audio while this one was open: call `takeSharedAudio`. */
  addListener(eventName: 'audioShared', listener: () => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
