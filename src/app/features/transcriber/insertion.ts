import { diffWords } from './word-diff';

/** A cursor (start = end) or a selection in the editor text. */
export interface TextRange {
  readonly start: number;
  readonly end: number;
}

export interface Insertion {
  readonly text: string;
  /** Where the new piece stands in `text`, without the spaces around it. */
  readonly at: TextRange;
}

const INSIDE_WORD = /[\p{L}\p{M}\p{N}\u200c]/u;
const OPENING = /[\s(«"[{]/u;
const CLOSING = /[\s.,:;!?،؛؟…)»"\]}]/u;

const isEnd = (text: string, range: TextRange) => !text.slice(range.start).trim();

/**
 * Where a dictation goes for this cursor or selection: null for the end of the text. A cursor in a
 * word, as after a tap on it, stands for the end of that word.
 */
export function insertionPoint(text: string, range: TextRange | null): TextRange | null {
  if (!range || range.start < 0 || range.end > text.length || range.start > range.end) return null;
  let { start, end } = range;
  if (start === end && start > 0 && INSIDE_WORD.test(text[start - 1])) {
    while (end < text.length && INSIDE_WORD.test(text[end])) end++;
    start = end;
  }
  if (start === end && isEnd(text, { start, end })) return null;
  return { start, end };
}

/** Puts `piece` in place of `range`, with spaces to its neighbours where they belong. */
export function insertAt(text: string, piece: string, range: TextRange): Insertion {
  const before = text.slice(0, range.start);
  const after = text.slice(range.end);
  const left = before && !OPENING.test(before.at(-1)!) ? ' ' : '';
  const right = after && !CLOSING.test(after[0]) ? ' ' : '';
  const start = before.length + left.length;
  return {
    text: before + left + piece + right + after,
    at: { start, end: start + piece.length },
  };
}

/** As a paragraph of its own at the end. */
export function insertAtEnd(text: string, piece: string): Insertion {
  const start = text ? text.length + 1 : 0;
  return { text: text ? `${text}\n${piece}` : piece, at: { start, end: start + piece.length } };
}

/**
 * The place in the recognizer's text that belongs to `at` in the editor text: after the words that
 * the comparison of the two lines up with the words before it.
 */
export function rawPosition(raw: string, text: string, at: number): number {
  let left = text.slice(0, at).split(/\s+/u).filter(Boolean).length;
  let words = 0;
  for (const token of diffWords(raw, text)) {
    if (left === 0) break;
    if (token.kind !== 'added') words++;
    if (token.kind !== 'removed') left--;
  }
  if (!words) return 0;
  const matches = raw.matchAll(/\S+/gu);
  for (const match of matches) if (--words === 0) return match.index + match[0].length;
  return raw.length;
}
