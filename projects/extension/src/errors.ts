import type { DictationError } from './messages';

const MIC_ERRORS = new Set(['NotAllowedError', 'NotFoundError', 'SecurityError']);

/**
 * What a failed start means for the user. The shared capture wraps a refused permission in an
 * Error with the DOMException as its cause, so both are checked.
 */
export function startError(e: unknown): DictationError {
  const name = (e as { name?: string } | null)?.name ?? '';
  const cause = (e as { cause?: { name?: string } } | null)?.cause?.name ?? '';
  return [name, cause].some((n) => MIC_ERRORS.has(n)) ? 'microphone' : 'failed';
}
