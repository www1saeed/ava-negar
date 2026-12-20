/**
 * Port: spelling suggestions for Persian words, for text that is already Persian (the recognizer's
 * output). Asynchronous so an adapter can load its word list only when first needed. Offline.
 */
export type SuggestionReason =
  'unknown' | 'homophone' | 'split' | 'merge' | 'colloquial' | 'learned' | 'context';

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

/**
 * The user's corrections as data (they go to a web worker): what a word should read, by its
 * storage id with the context (see `learnedId`).
 */
export type LearnedTable = ReadonlyMap<string, string>;

const PREV_SEP = '\u241f';
const NEXT_SEP = '\u241e';

/** Storage id of a correction with its context, as in Negar. */
export const learnedId = (key: string, prev?: string, next?: string) =>
  `${prev ? prev + PREV_SEP : ''}${key}${next ? NEXT_SEP + next : ''}`;

/** The correction for a word: both neighbours first, then each one, then the word alone. */
export function learnedValue<T>(
  table: ReadonlyMap<string, T>,
  key: string,
  prev?: string,
  next?: string,
): T | undefined {
  return (
    (prev && next ? table.get(learnedId(key, prev, next)) : undefined) ??
    (prev ? table.get(learnedId(key, prev)) : undefined) ??
    (next ? table.get(learnedId(key, undefined, next)) : undefined) ??
    table.get(key)
  );
}

/** A lookup over a table of corrections. */
export const learnedLookup =
  (table: LearnedTable): LearnedLookup =>
  (key, prev, next) =>
    learnedValue(table, key, prev, next);

/** Colloquial words (دیگه, نیومدی): kept as spoken, written form offered, or written form as best. */
export type ColloquialMode = 'keep' | 'offer' | 'replace';

/**
 * Which words are marked: those the suggester is unsure about ("few"), or also every word that is
 * not in its dictionary ("unknown").
 */
export type MarkingLevel = 'few' | 'unknown';

export interface SuggestRequest {
  /** The user's own corrections, which win over everything else (reason "learned"). */
  readonly learned?: LearnedTable;
  /** Default "offer". */
  readonly colloquial?: ColloquialMode;
  /** Default "few". */
  readonly marking?: MarkingLevel;
  /**
   * A background check of the whole text: a newer one may replace it before it starts (its
   * promise then rejects with `SupersededError`).
   */
  readonly scan?: boolean;
}

/** A background check replaced by a newer one before it started. */
export class SupersededError extends Error {
  constructor() {
    super('Replaced by a newer check');
    this.name = 'SupersededError';
  }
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
  /**
   * Calls the listener when later results may differ from earlier ones for the same input (Negar's
   * context model finished loading): results kept from before are stale. Optional.
   */
  onImproved?(listener: () => void): void;
}
