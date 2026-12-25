import {
  fillGaps,
  GAP_SLOT,
  RECOGNIZER_GAP,
} from '../../../src/app/core/domain/speech-to-text-engine';

export interface RecognizedText {
  readonly text: string;
  /** Its last mark was added: a search field, or the middle of a sentence, does not want it. */
  readonly addedEnd: boolean;
}

/** The recognizer's text as it is inserted: marks (if on) first, then Negar (if on). */
export async function finishText(
  rawText: string,
  steps: {
    readonly punctuate?: (text: string) => Promise<string>;
    readonly normalize?: (text: string) => string;
  },
): Promise<RecognizedText> {
  // As in the app: an ellipsis for a gap would look like a mark of the recognizer's own.
  const plain = fillGaps(rawText, GAP_SLOT).trim();
  let text = plain;
  try {
    text = (await steps.punctuate?.(plain)) ?? plain;
  } catch (e) {
    console.warn(e); // The words matter more than the marks.
  }
  const addedEnd = text !== plain && /[.،؟]$/u.test(text);
  text = (steps.normalize?.(text) ?? text).trim();
  return { text: text.replaceAll(GAP_SLOT, RECOGNIZER_GAP), addedEnd };
}
