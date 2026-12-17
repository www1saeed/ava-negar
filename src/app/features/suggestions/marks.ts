import type { EditorWord, MarkKind } from './suggestions.store';

export interface MarkPiece {
  readonly text: string;
  readonly kind: MarkKind | null;
}

/**
 * The text cut into pieces for the layer behind the editor: marked words and the text between.
 * Words whose offsets no longer match the text (it changed since) are skipped. A final zero-width
 * space gives a trailing line break its height, as in the textarea.
 */
export function markPieces(text: string, words: readonly EditorWord[]): MarkPiece[] {
  const pieces: MarkPiece[] = [];
  let at = 0;
  for (const w of [...words].sort((a, b) => a.start - b.start)) {
    if (!w.kind || w.start < at || text.slice(w.start, w.end) !== w.text) continue;
    if (w.start > at) pieces.push({ text: text.slice(at, w.start), kind: null });
    pieces.push({ text: w.text, kind: w.kind });
    at = w.end;
  }
  pieces.push({ text: text.slice(at) + '​', kind: null });
  return pieces;
}
