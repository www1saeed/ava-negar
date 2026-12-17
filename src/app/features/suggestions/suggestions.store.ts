import { computed, inject, Injectable, signal } from '@angular/core';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import type { WordSuggestion } from '../../core/domain';
import { addQuiet, editedWords, shiftSpans, type Span, textEdit } from './edit-tracking';

/** How a word is marked in the editor: in doubt, or changed by the app. */
export type MarkKind = 'uncertain' | 'corrected';

export interface EditorWord extends WordSuggestion {
  readonly kind: MarkKind | null;
  /** The app changed this word from what the recognizer wrote. */
  readonly corrected: boolean;
  /** What the user can pick instead of the word as it stands, most likely first. */
  readonly options: readonly string[];
}

/** A corrected transcript piece and where the app changed it (offsets into that piece). */
export interface Correction {
  readonly text: string;
  readonly spans: readonly Span[];
}

const unique = (values: readonly string[], except: string) =>
  [...new Set(values)].filter((v) => v && v !== except);

/**
 * Word suggestions for the editor: applies the likely spellings to new transcripts and keeps the
 * suggestions for the current text up to date. Remembers, per place in the text, what it changed
 * (so a changed word still offers what the recognizer wrote) and which words the user wrote, picked
 * or kept (those are not marked again). The places follow every edit.
 */
@Injectable()
export class SuggestionsStore {
  private readonly suggester = inject(WORD_SUGGESTER);
  private readonly raw = signal<readonly WordSuggestion[]>([]);
  private readonly spans = signal<readonly Span[]>([]);
  private version = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly words = computed<readonly EditorWord[]>(() => {
    const spans = this.spans();
    return this.raw().map((w) => {
      const correction = spans.find(
        (s) => s.kind === 'corrected' && s.start === w.start && s.end === w.end,
      );
      const quiet = spans.some((s) => s.kind === 'quiet' && s.start < w.end && s.end > w.start);
      const options = unique([...(correction?.originals ?? []), w.best, ...w.candidates], w.text);
      const doubtful = correction ? !!correction.uncertain : w.uncertain || w.best !== w.text;
      const kind: MarkKind | null =
        quiet || !options.length ? null : doubtful ? 'uncertain' : correction ? 'corrected' : null;
      return { ...w, kind, corrected: !!correction, options };
    });
  });
  readonly uncertainCount = computed(
    () => this.words().filter((w) => w.kind === 'uncertain').length,
  );

  /**
   * The most likely spellings for a new piece of transcript, with the places changed. Colloquial
   * words stay as spoken. Without the word list (it failed to load) the text stays.
   */
  async correct(text: string): Promise<Correction> {
    let words: readonly WordSuggestion[];
    try {
      words = await this.suggester.suggest(text);
    } catch {
      return { text, spans: [] };
    }
    let out = '';
    let at = 0;
    const spans: Span[] = [];
    for (const w of [...words].sort((a, b) => a.start - b.start)) {
      if (w.best === w.text || w.reasons.includes('colloquial') || w.start < at) continue;
      out += text.slice(at, w.start);
      spans.push({
        start: out.length,
        end: out.length + w.best.length,
        kind: 'corrected',
        originals: unique([w.text, ...w.candidates], w.best),
        uncertain: w.uncertain,
      });
      out += w.best;
      at = w.end;
    }
    return { text: out + text.slice(at), spans };
  }

  /** Records the corrections of a piece that now starts at `offset` in the editor text. */
  place(correction: Correction, offset: number): void {
    if (!correction.spans.length) return;
    this.spans.update((s) =>
      [
        ...s,
        ...correction.spans.map((c) => ({ ...c, start: c.start + offset, end: c.end + offset })),
      ].sort((a, b) => a.start - b.start),
    );
  }

  /**
   * The editor text changed. Remembered places follow the edit; words the user typed are not
   * marked again (the app's own changes, such as a new dictation, do not count as typed).
   */
  edited(old: string, next: string, byUser: boolean): void {
    const edit = textEdit(old, next);
    if (!edit) return;
    let spans = shiftSpans(this.spans(), edit, next);
    const typed = byUser ? editedWords(edit, next, old) : null;
    if (typed) spans = addQuiet(spans, typed);
    this.spans.set(spans);
  }

  /** Recomputes the suggestions for the text after a short pause; older results are dropped. */
  update(text: string, delay = 300): void {
    clearTimeout(this.timer);
    const version = ++this.version;
    if (!text.trim()) {
      this.raw.set([]);
      return;
    }
    this.timer = setTimeout(async () => {
      try {
        const words = await this.suggester.suggest(text);
        if (version === this.version) this.raw.set(words);
      } catch {
        if (version === this.version) this.raw.set([]);
      }
    }, delay);
  }

  /** The word at a cursor position in the text, if it has anything to offer. */
  at(text: string, offset: number): EditorWord | null {
    return (
      this.words().find(
        (w) =>
          w.start <= offset &&
          offset <= w.end &&
          w.options.length > 0 &&
          text.slice(w.start, w.end) === w.text,
      ) ?? null
    );
  }

  /** The user keeps this word as it is, at this place: no longer marked. */
  keep(word: Pick<WordSuggestion, 'start' | 'end'>): void {
    this.spans.update((s) => addQuiet(s, word));
  }

  /** Suggestions off (Negar unchecked): nothing is marked. */
  pause(): void {
    clearTimeout(this.timer);
    this.version++;
    this.raw.set([]);
  }

  /**
   * Forgets everything and returns a function that brings the remembered places back (for an undo
   * of Clear, together with the text they belong to).
   */
  reset(): () => void {
    const spans = this.spans();
    this.pause();
    this.spans.set([]);
    return () => this.spans.set(spans);
  }
}
