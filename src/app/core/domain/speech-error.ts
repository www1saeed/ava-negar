/**
 * Why recording or recognition failed, the same on every platform. The interface turns the code
 * into a text of its language (`I18n.errorText`).
 */
export const SPEECH_ERROR_CODES = [
  'MIC_DENIED',
  'MIC_UNAVAILABLE',
  'RECORDING_FAILED',
  'RECORDING_CUT',
  'AUDIO_UNSUPPORTED',
  'AUDIO_TOO_LONG',
  'AUDIO_MISSING',
  'PICK_FAILED',
  'NO_SPEECH',
  'MODEL_MISSING',
  'MODEL_LOAD_FAILED',
  'OUT_OF_MEMORY',
  'TRANSCRIBE_FAILED',
  'DOWNLOAD_FAILED',
] as const;
export type SpeechErrorCode = (typeof SPEECH_ERROR_CODES)[number];

/** Its message is the code, then the technical detail: `AUDIO_UNSUPPORTED: no audio track`. */
export class SpeechError extends Error {
  constructor(
    readonly code: SpeechErrorCode,
    detail?: string,
    options?: ErrorOptions,
  ) {
    super(detail ? `${code}: ${detail}` : code, options);
    this.name = 'SpeechError';
  }
}
