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
  /**
   * Worth marking: low confidence and something to choose from, or (marking "unknown") a word
   * that is not known, even with nothing to offer.
   */
  readonly uncertain: boolean;
  /** A dictionary word, a known inflection of one or a known colloquial form. */
  readonly known?: boolean;
}

/** A learned correction for a word, with the neighbouring words as context (as in Negar). */
export type LearnedLookup = (word: string, prev?: string, next?: string) => string | undefined;

/** Colloquial words (دیگه, نیومدی): kept as spoken, written form offered, or written form as best. */
export type ColloquialMode = 'keep' | 'offer' | 'replace';

/**
 * Which words are marked: those the suggester is unsure about ("few"), or also every word that is
 * not in its dictionary ("unknown").
 */
export type MarkingLevel = 'few' | 'unknown';

export interface SuggestRequest {
  /** The user's own corrections, which win over everything else (reason "learned"). */
  readonly learned?: LearnedLookup;
  /** Default "offer". */
  readonly colloquial?: ColloquialMode;
  /** Default "few". */
  readonly marking?: MarkingLevel;
}

/** A word in its place: the words right before and after it. */
export interface CandidatesRequest {
  readonly prev?: string;
  readonly next?: string;
  /** Offer the written form of a colloquial word. Default true. */
  readonly colloquial?: boolean;
}

export interface WordSuggester {
  suggest(text: string, request?: SuggestRequest): Promise<readonly WordSuggestion[]>;
  /**
   * Spellings to offer for any word, also one that looks right; most likely first, the word itself
   * not included. Searched on demand, when the user opens the word.
   */
  candidates(word: string, request?: CandidatesRequest): Promise<readonly string[]>;
}
