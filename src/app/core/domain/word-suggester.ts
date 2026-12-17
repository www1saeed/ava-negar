/**
 * Port: spelling suggestions for Persian words, for text that is already Persian (the recognizer's
 * output). Asynchronous so an adapter can load its word list only when first needed. Offline.
 */
export type SuggestionReason =
  'unknown' | 'homophone' | 'split' | 'merge' | 'colloquial' | 'learned';

export interface WordSuggestion {
  /** Offsets into the text (end exclusive). */
  readonly start: number;
  readonly end: number;
  /** The word as written. */
  readonly text: string;
  /** The most likely spelling; may differ from text. */
  readonly best: string;
  /** Other spellings, most likely first. */
  readonly candidates: readonly string[];
  /** 0–1. */
  readonly confidence: number;
  readonly reasons: readonly SuggestionReason[];
  /** Worth marking: low confidence and something to choose from. */
  readonly uncertain: boolean;
}

export interface WordSuggester {
  suggest(text: string): Promise<readonly WordSuggestion[]>;
}
