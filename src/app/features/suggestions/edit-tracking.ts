/**
 * Keeps ranges of the editor text in place while the text changes: what the app corrected (with
 * the original spelling) and words the user wrote or kept, which are not marked again.
 */

export interface Span {
  readonly start: number;
  readonly end: number;
  /**
   * corrected: changed by the app; quiet: written, picked or kept by the user; gap: the recognizer
   * could not write a word here (see `fillGaps`).
   */
  readonly kind: 'corrected' | 'quiet' | 'gap';
  /** For corrected spans: what the recognizer wrote and the other candidates of that moment. */
  readonly originals?: readonly string[];
  readonly uncertain?: boolean;
  /** For corrected spans: the change came from a learned correction. */
  readonly learned?: boolean;
  /** For corrected spans: a number in words, now in digits. */
  readonly number?: boolean;
}

/** One change between two versions of a text: old[start, oldEnd) became next[start, newEnd). */
export interface TextEdit {
  readonly start: number;
  readonly oldEnd: number;
  readonly newEnd: number;
}

const WORD_CHAR = /[\p{L}\p{M}\p{N}‌]/u;
const isWordChar = (ch: string | undefined) => ch !== undefined && WORD_CHAR.test(ch);

/** The changed region, from the common start and end of both texts; null when they are equal. */
export function textEdit(old: string, next: string): TextEdit | null {
  if (old === next) return null;
  let start = 0;
  const max = Math.min(old.length, next.length);
  while (start < max && old[start] === next[start]) start++;
  let tail = 0;
  while (tail < max - start && old[old.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  return { start, oldEnd: old.length - tail, newEnd: next.length - tail };
}

/**
 * Whether an edit changes the word in [start, end) of the old text. An edit that only touches the
 * word's edge changes it when it adds letters there or removes the separator next to it; a new line
 * after the last word (the next dictation) leaves it alone.
 */
function changesWord(span: Span, edit: TextEdit, inserted: string): boolean {
  const deleted = edit.oldEnd > edit.start;
  if (span.start < edit.oldEnd && span.end > edit.start) return true;
  if (span.end === edit.start) return deleted || isWordChar(inserted[0]);
  if (span.start === edit.oldEnd) return deleted || isWordChar(inserted[inserted.length - 1]);
  return false;
}

/**
 * The spans after an edit: changed words drop out, later spans move along. A gap is no word: only
 * an edit inside it removes it, not one at its edge (a space deleted next to it).
 */
export function shiftSpans(spans: readonly Span[], edit: TextEdit, next: string): Span[] {
  const inserted = next.slice(edit.start, edit.newEnd);
  const delta = edit.newEnd - edit.oldEnd;
  const out: Span[] = [];
  for (const s of spans) {
    const changed =
      s.kind === 'gap'
        ? s.start < edit.oldEnd && s.end > edit.start
        : changesWord(s, edit, inserted);
    if (changed) continue;
    out.push(s.start >= edit.oldEnd ? { ...s, start: s.start + delta, end: s.end + delta } : s);
  }
  return out;
}

/**
 * The words of the new text the edit touched, widened to whole words; null if it touched none.
 * Typing or deleting only spaces changes a word only where it splits or joins words.
 */
export function editedWords(
  edit: TextEdit,
  next: string,
  old: string,
): { start: number; end: number } | null {
  const inserted = next.slice(edit.start, edit.newEnd);
  const deleted = old.slice(edit.start, edit.oldEnd);
  const letters = [...inserted, ...deleted].some(isWordChar);
  const splitsOrJoins = isWordChar(next[edit.start - 1]) && isWordChar(next[edit.newEnd]);
  if (!letters && !(splitsOrJoins && (inserted || deleted))) return null;
  let start = edit.start;
  let end = edit.newEnd;
  while (start > 0 && isWordChar(next[start - 1])) start--;
  while (end < next.length && isWordChar(next[end])) end++;
  while (start < end && !isWordChar(next[start])) start++;
  while (end > start && !isWordChar(next[end - 1])) end--;
  return start < end ? { start, end } : null;
}

/** Adds a quiet span, merged with quiet spans it overlaps or touches. */
export function addQuiet(spans: readonly Span[], range: { start: number; end: number }): Span[] {
  let { start, end } = range;
  const out: Span[] = [];
  for (const s of spans) {
    if (s.kind === 'quiet' && s.start <= end && s.end >= start) {
      start = Math.min(start, s.start);
      end = Math.max(end, s.end);
    } else if (s.kind !== 'quiet' && s.start < end && s.end > start) {
      // The user's word replaces what the app wrote there, or fills the gap.
      continue;
    } else {
      out.push(s);
    }
  }
  out.push({ start, end, kind: 'quiet' });
  return out.sort((a, b) => a.start - b.start);
}
