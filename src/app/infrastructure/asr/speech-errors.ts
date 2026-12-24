import { SPEECH_ERROR_CODES, SpeechError, type SpeechErrorCode } from '../../core/domain';

/** The plugin's codes that have another name in the domain; the others are the same. */
const PLUGIN_CODES: Readonly<Record<string, SpeechErrorCode>> = {
  PERMISSION_DENIED: 'MIC_DENIED',
  AUDIO_MISSING: 'AUDIO_UNSUPPORTED',
  AUDIO_EMPTY: 'NO_SPEECH',
};

/**
 * Any failure of the engine as a {@link SpeechError}: by the plugin's error code, as out of memory
 * where the message says so, else with `otherwise`.
 */
export function toSpeechError(e: unknown, otherwise: SpeechErrorCode): SpeechError {
  if (e instanceof SpeechError) return e;
  const detail = e instanceof Error ? e.message : String(e);
  const given = (e as { code?: unknown } | null)?.code;
  const code =
    typeof given === 'string'
      ? (PLUGIN_CODES[given] ?? SPEECH_ERROR_CODES.find((c) => c === given))
      : undefined;
  const memory = /out of memory|memory allocation|allocation failed|bad_alloc/i.test(detail);
  return new SpeechError(code ?? (memory ? 'OUT_OF_MEMORY' : otherwise), detail, { cause: e });
}
