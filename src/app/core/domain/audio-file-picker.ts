/** An audio file the user chose; `uri` goes to `SpeechToTextEngine.transcribeAudioFile`. */
export interface PickedAudioFile {
  readonly uri: string;
  readonly name: string;
  readonly sizeBytes?: number;
}

/** Port: lets the user choose one audio file. Resolves `null` when they cancel. */
export interface AudioFilePicker {
  pickAudioFile(): Promise<PickedAudioFile | null>;
}
