import { computed, inject, Injectable, signal } from '@angular/core';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import type { WordSuggestion } from '../../core/domain';

/** How a word is marked in the editor: in doubt, or changed by the app. */
export type MarkKind = 'uncertain' | 'corrected';

export interface EditorWord extends WordSuggestion {
  readonly kind: MarkKind | null;
  /** The app changed this word from what the recognizer wrote. */
  readonly corrected: boolean;
  /** What the user can pick instead of the word as it stands, most likely first. */
  readonly options: readonly string[];
}

interface Correction {
  /** The spellings the recognizer wrote and the other candidates of that moment. */
  readonly originals: readonly string[];
  readonly uncertain: boolean;
}

const unique = (values: readonly string[], except: string) =>
  [...new Set(values)].filter((v) => v && v !== except);

/**
 * Word suggestions for the editor: applies the likely spellings to new transcripts, keeps the
 * suggestions for the current text up to date and remembers what it changed, so a changed word
 * still offers what the recognizer wrote.
 */
@Injectable()
export class SuggestionsStore {
  private readonly suggester = inject(WORD_SUGGESTER);
  private readonly raw = signal<readonly WordSuggestion[]>([]);
  /** Words the app changed: current spelling → what it was. */
  private readonly corrections = signal<ReadonlyMap<string, Correction>>(new Map());
  /** Words the user kept or picked: not marked again in this session. */
  private readonly dismissed = signal<ReadonlySet<string>>(new Set());
  private version = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly words = computed<readonly EditorWord[]>(() => {
    const corrections = this.corrections();
    const dismissed = this.dismissed();
    return this.raw().map((w) => {
      const correction = corrections.get(w.text);
      const options = unique([...(correction?.originals ?? []), w.best, ...w.candidates], w.text);
      const doubtful = w.uncertain || w.best !== w.text;
      const kind: MarkKind | null =
        dismissed.has(w.text) || !options.length
          ? null
          : correction
            ? correction.uncertain
              ? 'uncertain'
              : 'corrected'
            : doubtful
              ? 'uncertain'
              : null;
      return { ...w, kind, corrected: !!correction, options };
    });
  });
  readonly uncertainCount = computed(
    () => this.words().filter((w) => w.kind === 'uncertain').length,
  );

  /**
   * Applies the most likely spellings to a new piece of transcript and remembers each change.
   * Colloquial words stay as spoken. Without the word list (it failed to load) the text stays.
   */
  async correct(text: string): Promise<string> {
    let words: readonly WordSuggestion[];
    try {
      words = await this.suggester.suggest(text);
    } catch {
      return text;
    }
    let out = text;
    const corrections = new Map(this.corrections());
    for (const w of [...words].sort((a, b) => b.start - a.start)) {
      if (w.best === w.text || w.reasons.includes('colloquial')) continue;
      out = out.slice(0, w.start) + w.best + out.slice(w.end);
      corrections.set(w.best, {
        originals: unique(
          [w.text, ...w.candidates, ...(corrections.get(w.best)?.originals ?? [])],
          w.best,
        ),
        uncertain: w.uncertain,
      });
    }
    this.corrections.set(corrections);
    return out;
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

  /** The user keeps this spelling (or just picked it): no longer marked. */
  keep(word: string): void {
    this.dismissed.update((s) => new Set(s).add(word));
    if (this.corrections().has(word)) {
      this.corrections.update((m) => {
        const next = new Map(m);
        next.delete(word);
        return next;
      });
    }
  }

  /** Suggestions off (Negar unchecked): nothing is marked. */
  pause(): void {
    clearTimeout(this.timer);
    this.version++;
    this.raw.set([]);
  }

  reset(): void {
    this.pause();
    this.corrections.set(new Map());
    this.dismissed.set(new Set());
  }
}
