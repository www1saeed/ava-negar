/** An audio file the user chose; `uri` goes to `SpeechToTextEngine.transcribeAudioFile`. */
export interface PickedAudioFile {
  readonly uri: string;
  readonly name: string;
  readonly sizeBytes?: number;
  /** A shared file the app keeps: call it once the file is text or not wanted. */
  readonly release?: () => void;
}

/** Port: lets the user choose one audio file. Resolves `null` when they cancel. */
export interface AudioFilePicker {
  pickAudioFile(): Promise<PickedAudioFile | null>;
  /** Calls the listener for every file another app shares, also for those from before the call. */
  onShared?(listener: (file: PickedAudioFile) => void, failed?: (error: unknown) => void): void;
}
