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

/** A learned correction for a word, with the neighbouring words as context (as in Negar). */
export type LearnedLookup = (word: string, prev?: string, next?: string) => string | undefined;

/** Colloquial words (دیگه, نیومدی): kept as spoken, written form offered, or written form as best. */
export type ColloquialMode = 'keep' | 'offer' | 'replace';

export interface SuggestRequest {
  /** The user's own corrections, which win over everything else (reason "learned"). */
  readonly learned?: LearnedLookup;
  /** Default "offer". */
  readonly colloquial?: ColloquialMode;
}

export interface WordSuggester {
  suggest(text: string, request?: SuggestRequest): Promise<readonly WordSuggestion[]>;
}
