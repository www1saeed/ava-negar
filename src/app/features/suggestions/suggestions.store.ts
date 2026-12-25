import { computed, inject, Injectable, signal } from '@angular/core';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import {
  type MarkingLevel,
  numbersInWords,
  RECOGNIZER_GAP,
  SupersededError,
  type SuggestionReason,
  type SuggestRequest,
  type WordSuggestion,
} from '../../core/domain';
import { AppSettings } from '../../core/settings/app-settings';
import { type Context, LearnedCorrections } from '../learning/learned-corrections';
import {
  addQuiet,
  editedWords,
  shiftSpans,
  type Span,
  type TextEdit,
  textEdit,
} from './edit-tracking';

/**
 * How a word is marked in the editor: in doubt, not in the dictionary and nothing to offer
 * (marking "unknown" only), changed by the app, or a place the recognizer could not write (a gap).
 */
export type MarkKind = 'uncertain' | 'unknown' | 'corrected' | 'gap';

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
  private readonly learned = inject(LearnedCorrections);
  private readonly settings = inject(AppSettings);
  /** The text the suggestions belong to. */
  private text = '';
  /** The editor text as of the last change: gaps are checked against it, not against a scan. */
  private readonly editorText = signal('');
  /** Suggestions are off: gaps are kept but not shown. */
  private readonly paused = signal(false);
  /**
   * A marked or corrected word the user is changing: what the recognizer wrote, its neighbours and
   * where it is now. Learned after a pause in typing (with the next suggestions).
   */
  private pending: {
    key: string;
    context: Context;
    start: number;
    end: number;
    /** Picked or typed in the bar: learned even as several words (a split, هیچ وقت). */
    chosen?: boolean;
    /**
     * What it was last learned as. Each check learns the word again; the same value is skipped,
     * so a correction deleted in the settings (which checks the text again) stays deleted.
     */
    learnedAs?: string;
    /** What it was last offered for the other places as (see `learnedOffer`). */
    offeredAs?: string;
  } | null = null;
  /** The text the current suggestions belong to. */
  private readonly rawText = signal('');

  constructor() {
    // Negar's context model loaded: drop the spellings searched without it and check the text again.
    this.suggester.onImproved?.(() => {
      this.generation++;
      this.more.set(new Map());
      // With the usual pause: a word being typed is learned only once the typing stops.
      if (this.text.trim() && !this.paused()) this.update(this.text);
    });
  }
  /** Colloquial words of that text, found without learned corrections. */
  private readonly colloquial = signal<readonly WordSuggestion[]>([]);
  private readonly raw = signal<readonly WordSuggestion[]>([]);
  private readonly spans = signal<readonly Span[]>([]);
  /** Spellings searched on demand for a word in its context (see `expand`). */
  private readonly more = signal<ReadonlyMap<string, readonly string[]>>(new Map());
  /** Words whose spellings are being searched. */
  private readonly searching = signal<ReadonlySet<string>>(new Set());
  private version = 0;
  /** Counts the times the suggester improved: spellings searched before are dropped. */
  private generation = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly words = computed<readonly EditorWord[]>(() => {
    const spans = this.spans();
    const text = this.rawText();
    // A correction that became several words (حقیقتیه → حقیقتی است) is one word to pick from, and so is
    // a number, which the suggester does not report.
    const phrases = spans.filter(
      (s) => s.kind === 'corrected' && (s.number || /\s/u.test(text.slice(s.start, s.end))),
    );
    const inPhrase = (w: Pick<WordSuggestion, 'start' | 'end'>) =>
      phrases.some((s) => s.start <= w.start && w.end <= s.end);
    const phraseWords: EditorWord[] = phrases
      .filter((s) => s.end <= text.length)
      .map((s) => {
        const quiet = spans.some((q) => q.kind === 'quiet' && q.start < s.end && q.end > s.start);
        const phrase = text.slice(s.start, s.end);
        const options = unique([...(s.originals ?? [])], phrase);
        return {
          start: s.start,
          end: s.end,
          text: phrase,
          best: phrase,
          candidates: [],
          confidence: 1,
          reasons: s.learned ? ['learned'] : [],
          uncertain: !!s.uncertain,
          kind: quiet || !options.length ? null : s.uncertain ? 'uncertain' : 'corrected',
          corrected: true,
          options,
        };
      });
    const single = this.raw()
      .filter((w) => !inPhrase(w))
      .map((w) => {
        const correction = spans.find(
          (s) => s.kind === 'corrected' && s.start === w.start && s.end === w.end,
        );
        const quiet = spans.some((s) => s.kind === 'quiet' && s.start < w.end && s.end > w.start);
        const options = unique([...(correction?.originals ?? []), w.best, ...w.candidates], w.text);
        const reasons: readonly SuggestionReason[] = correction?.learned ? ['learned'] : w.reasons;
        const doubtful = correction ? !!correction.uncertain : w.uncertain || w.best !== w.text;
        // Marking "unknown": a word the suggester does not know is marked even with nothing to offer.
        const unknown = !correction && w.uncertain && w.known === false;
        const kind: MarkKind | null = quiet
          ? null
          : !options.length
            ? unknown
              ? 'unknown'
              : null
            : doubtful
              ? 'uncertain'
              : correction
                ? 'corrected'
                : null;
        return { ...w, reasons, kind, corrected: !!correction, options };
      });
    // Places the recognizer could not write (often a number): marked until filled in or kept,
    // also when the scan of the text failed.
    const editorText = this.editorText();
    const gapWords: EditorWord[] = (this.paused() ? [] : spans)
      .filter(
        (s) =>
          s.kind === 'gap' &&
          editorText.slice(s.start, s.end) === RECOGNIZER_GAP &&
          !spans.some((q) => q.kind === 'quiet' && q.start < s.end && q.end > s.start),
      )
      .map((s) => ({
        start: s.start,
        end: s.end,
        text: RECOGNIZER_GAP,
        best: RECOGNIZER_GAP,
        candidates: [],
        confidence: 0,
        reasons: [],
        uncertain: true,
        kind: 'gap',
        corrected: false,
        options: [],
      }));
    const gapAt = (w: Pick<WordSuggestion, 'start' | 'end'>) =>
      gapWords.some((g) => g.start === w.start && g.end === w.end);
    return [...single.filter((w) => !gapAt(w)), ...phraseWords, ...gapWords].sort(
      (a, b) => a.start - b.start,
    );
  });
  /**
   * Colloquial words in the text that have a written form, counted without the learned
   * corrections (a learned word reports only "learned", but Written language converts it too).
   */
  /**
   * The learned corrections the suggestions use (none with learning off): a change, such as one
   * deleted in the settings, needs a new check.
   */
  readonly learnedTable = computed(() =>
    this.settings.learn() ? this.learned.table() : undefined,
  );
  readonly colloquialCount = computed(() => this.colloquial().filter(isColloquial).length);
  /** The marked words in doubt (unknown ones and gaps included), in text order. */
  readonly uncertainWords = computed(() => this.words().filter(isDoubt));
  readonly uncertainCount = computed(() => this.uncertainWords().length);

  /**
   * The words in doubt that still stand where they were found in this text: right after an edit
   * (before the suggestions are recomputed) older ranges may point at other text.
   */
  uncertainIn(text: string): readonly EditorWord[] {
    return this.uncertainWords().filter((w) => text.slice(w.start, w.end) === w.text);
  }

  /**
   * The next (or previous) word in doubt in this text after a cursor position, starting again at
   * the other end.
   */
  nextUncertain(text: string, offset: number, direction: 1 | -1 = 1): EditorWord | null {
    const list = this.uncertainIn(text);
    if (!list.length) return null;
    if (direction === 1) return list.find((w) => w.start > offset) ?? list[0];
    return [...list].reverse().find((w) => w.end < offset) ?? list[list.length - 1];
  }

  /**
   * The safe corrections for a new piece of transcript, with the places changed. Words in doubt
   * stay as recognized, marked with the other spelling on offer; colloquial words stay as spoken. Without the word list (it failed to load) the text stays.
   */
  async correct(text: string): Promise<Correction> {
    let words: readonly WordSuggestion[];
    try {
      words = await this.suggester.suggest(text, this.request());
    } catch {
      return { text, spans: [] };
    }
    let out = '';
    let at = 0;
    const spans: Span[] = [];
    for (const w of [...words].sort((a, b) => a.start - b.start)) {
      if (w.best === w.text || w.start < at) continue;
      // Colloquial words stay as spoken unless the setting says to write them. Another spelling the
      // suggester is unsure about is only offered: applied, it replaced more right words by wrong
      // ones than it repaired (12.24 % against 12.04 % word errors on 324 FLEURS sentences, method in
      // https://github.com/www1saeed/ava-negar/issues/105).
      const apply = w.reasons.includes('colloquial')
        ? this.settings.colloquial() === 'replace'
        : !w.uncertain || w.reasons.includes('learned');
      if (!apply) continue;
      out += text.slice(at, w.start);
      spans.push({
        start: out.length,
        end: out.length + w.best.length,
        kind: 'corrected',
        originals: unique([w.text, ...w.candidates], w.best),
        uncertain: w.uncertain,
        learned: w.reasons.includes('learned'),
      });
      out += w.best;
      at = w.end;
    }
    const corrected = { text: out + text.slice(at), spans };
    return this.settings.numbers() ? withDigits(corrected) : corrected;
  }

  /** Records the corrections of a piece that now starts at `offset` in the editor text. */
  place(correction: Correction, offset: number): void {
    if (!correction.spans.length) return;
    this.addSpans(correction.spans, offset);
  }

  /**
   * Records the gaps (see `fillGaps`) of a piece that now starts at `offset` in the editor text:
   * where each {@link RECOGNIZER_GAP} stands in the piece.
   */
  placeGaps(starts: readonly number[], offset: number): void {
    if (!starts.length) return;
    this.addSpans(
      starts.map((start) => ({ start, end: start + RECOGNIZER_GAP.length, kind: 'gap' as const })),
      offset,
    );
  }

  /**
   * Where the gaps not yet filled in or kept stand in this text, also while suggestions are off:
   * carried over a reload with the text.
   */
  openGaps(text: string): readonly number[] {
    const spans = this.spans();
    return spans
      .filter(
        (s) =>
          s.kind === 'gap' &&
          text.slice(s.start, s.end) === RECOGNIZER_GAP &&
          !spans.some((q) => q.kind === 'quiet' && q.start < s.end && q.end > s.start),
      )
      .map((s) => s.start);
  }

  /** Numbers now in digits with the words they stand for, as {@link openGaps}. */
  numbersIn(text: string): readonly NumberPlace[] {
    return this.spans()
      .filter((s) => s.number && s.originals?.length && /^[۰-۹]/u.test(text.slice(s.start)))
      .map((s) => [s.start, s.end, s.originals![0]] as const);
  }

  placeNumbers(numbers: readonly NumberPlace[]): void {
    this.addSpans(
      numbers.map(([start, end, words]) => ({
        start,
        end,
        kind: 'corrected' as const,
        originals: [words],
        number: true,
      })),
      0,
    );
  }

  private addSpans(spans: readonly Span[], offset: number): void {
    this.spans.update((s) =>
      [...s, ...spans.map((c) => ({ ...c, start: c.start + offset, end: c.end + offset }))].sort(
        (a, b) => a.start - b.start,
      ),
    );
  }

  /**
   * The editor text changed. Remembered places follow the edit; words the user typed are not
   * marked again (the app's own changes, such as a new dictation, do not count as typed).
   */
  edited(old: string, next: string, byUser: boolean): void {
    const edit = textEdit(old, next);
    if (!edit) return;
    this.editorText.set(next);
    if (byUser) this.track(old, edit);
    this.movePending(edit, next, byUser);
    let spans = shiftSpans(this.spans(), edit, next);
    const typed = byUser ? editedWords(edit, next, old) : null;
    if (typed) spans = addQuiet(spans, typed);
    this.spans.set(spans);
  }

  /**
   * The last check of the whole text after a change: how many words and how long it took (after
   * the pause before it), with the marking level. Shown by the performance measurement.
   */
  readonly lastCheck = signal<{
    readonly words: number;
    readonly ms: number;
    readonly marking: MarkingLevel;
  } | null>(null);

  /** Recomputes the suggestions for the text after a short pause; older results are dropped. */
  update(text: string, delay = 300): void {
    clearTimeout(this.timer);
    this.text = text;
    this.editorText.set(text);
    this.paused.set(false);
    const version = ++this.version;
    if (!text.trim()) {
      this.set('', [], []);
      return;
    }
    this.timer = setTimeout(async () => {
      this.learnPending();
      try {
        const request = { ...this.request(), scan: true };
        const started = performance.now();
        const words = await this.suggester.suggest(text, request);
        // Learned corrections hide that a word is colloquial: a second pass without them, only then.
        const colloquial =
          request.colloquial === 'keep'
            ? []
            : request.learned && words.some((w) => w.reasons.includes('learned'))
              ? await this.suggester.suggest(text, { colloquial: request.colloquial, scan: true })
              : words;
        if (version !== this.version) return;
        // The corrections changed while it ran (one deleted in the settings): check again.
        if (request.learned !== this.request().learned) return this.update(text, 0);
        this.set(text, words, colloquial);
        this.lastCheck.set({
          words: text.split(/\s+/).filter(Boolean).length,
          ms: performance.now() - started,
          marking: request.marking ?? 'few',
        });
      } catch (e) {
        if (version === this.version && !(e instanceof SupersededError)) this.set('', [], []);
      }
    }, delay);
  }

  private set(
    text: string,
    words: readonly WordSuggestion[],
    colloquial: readonly WordSuggestion[],
  ) {
    this.rawText.set(text);
    this.raw.set(words);
    this.colloquial.set(colloquial);
  }

  /**
   * The word at a cursor position in the text, any word: one that looks right can be corrected too.
   * Its options include the spellings searched for it on demand (`expand`).
   */
  at(text: string, offset: number): EditorWord | null {
    const word = this.words().find(
      (w) => w.start <= offset && offset <= w.end && text.slice(w.start, w.end) === w.text,
    );
    if (!word) return null;
    const more = this.more().get(this.keyOf(text, word));
    return more ? { ...word, options: unique([...word.options, ...more], word.text) } : word;
  }

  /**
   * Searches more spellings for a word the user opened, also for one that looks right. Only then:
   * the search is slower than marking and most words are never opened.
   */
  async expand(text: string, word: Pick<EditorWord, 'start' | 'end' | 'text'>): Promise<void> {
    if (word.text === RECOGNIZER_GAP) return;
    const key = this.keyOf(text, word);
    if (this.more().has(key) || this.searching().has(key)) return;
    const generation = this.generation;
    this.searching.update((s) => new Set(s).add(key));
    let found: readonly string[] = [];
    try {
      const context = neighbours(text, word.start, word.end);
      found = await this.suggester.candidates(word.text, {
        ...context,
        colloquial: offersWritten(key),
      });
    } catch {
      // Word list not available: nothing more to offer, the word can still be typed over.
    }
    this.searching.update((s) => {
      const next = new Set(s);
      next.delete(key);
      return next;
    });
    // The suggester improved while it ran: the result may be stale, so search once more.
    if (generation !== this.generation) return this.expand(text, word);
    this.more.update((m) => {
      const next = new Map(m.size >= MORE_CACHE ? [] : m);
      return next.set(key, found);
    });
  }

  /** Spellings for this word are being searched. */
  isSearching(text: string, word: Pick<EditorWord, 'start' | 'end' | 'text'>): boolean {
    return this.searching().has(this.keyOf(text, word));
  }

  /**
   * The user replaces this word (a picked variant or a typed word): what it becomes is learned in
   * its context, like a retyped marked word, also when the word was not marked.
   */
  choose(text: string, word: Pick<EditorWord, 'start' | 'end' | 'text'>): void {
    if (!this.settings.learn()) return;
    const p = this.pending;
    const correction = this.spans().find(
      (s) => s.kind === 'corrected' && s.start === word.start && s.end === word.end,
    );
    // A filled gap or a number is no correction of a word: nothing to learn (a gap would map to
    // every number).
    if (word.text === RECOGNIZER_GAP || correction?.number) {
      if (p) this.learnPending(text.slice(p.start, p.end));
      this.pending = null;
      return;
    }
    if (p && !(p.start === word.start && p.end === word.end))
      this.learnPending(text.slice(p.start, p.end));
    this.pending = {
      key: correction?.originals?.[0] ?? word.text,
      context: neighbours(text, word.start, word.end),
      start: word.start,
      end: word.end,
      chosen: true,
    };
  }

  /**
   * A word in its context and whether written forms are offered: the spellings depend on nothing
   * else. A search still running for another setting fills only its own entry.
   */
  private keyOf(text: string, word: Pick<EditorWord, 'start' | 'end' | 'text'>): string {
    const { prev = '', next = '' } = neighbours(text, word.start, word.end);
    const written = this.settings.colloquial() === 'keep' ? '-' : '+';
    return `${written} ${prev} ${word.text} ${next}`;
  }

  /**
   * The user keeps this word as it is, at this place: no longer marked. If it came from a learned
   * correction, that correction is forgotten.
   */
  keep(word: Pick<WordSuggestion, 'start' | 'end'>): void {
    const context = neighbours(this.text, word.start, word.end);
    const span = this.spans().find(
      (s) => s.kind === 'corrected' && s.start === word.start && s.end === word.end,
    );
    const raw = this.raw().find((w) => w.start === word.start && w.end === word.end);
    if (span?.learned && span.originals?.[0]) this.learned.forget(span.originals[0], context);
    else if (raw?.reasons.includes('learned')) this.learned.forget(raw.text, context);
    this.spans.update((s) => addQuiet(s, word));
  }

  /**
   * The whole text in written language: every colloquial word gets its written form (دیگه → دیگر),
   * marked as corrected, so the spoken form stays one tap away (the user asked for the whole text,
   * typed words included). Remembered places follow. Null when
   * there is nothing to change or the word list is not available.
   */
  async written(text: string): Promise<Correction | null> {
    let words: readonly WordSuggestion[];
    try {
      // Colloquial forms only: a learned correction must not hide a colloquial word here.
      words = await this.suggester.suggest(text, { colloquial: 'replace' });
    } catch {
      return null;
    }
    const changes = [...words]
      .filter((w) => isColloquial(w) && w.best !== w.text)
      .sort((a, b) => a.start - b.start)
      .filter((w, i, all) => i === 0 || all[i - 1].end <= w.start);
    if (!changes.length) return null;
    return this.replaced(text, changes);
  }

  /**
   * A correction just learned (the word as the recognizer wrote it and what it became), offered for
   * the other places in the text where it applies; see `learnedPlaces` and `applyLearned`.
   */
  readonly learnedOffer = signal<{ readonly key: string; readonly value: string } | null>(null);

  /**
   * Where the learned correction applies elsewhere in this text: the word as the recognizer wrote it,
   * whose neighbours make the learned corrections give this value. Words the user typed or kept stay,
   * and so does a word inside an earlier correction of several words (its original would be lost).
   */
  learnedPlaces(text: string, offer: { key: string; value: string }): readonly WordPlace[] {
    if (!this.settings.learn() || !new RegExp(`^${WORD}$`, 'u').test(offer.key)) return [];
    const spans = this.spans();
    const places: WordPlace[] = [];
    for (const m of text.matchAll(new RegExp(WORD, 'gu'))) {
      if (m[0] !== offer.key) continue;
      const start = m.index;
      const end = start + m[0].length;
      const overlaps = (s: Span) => s.start < end && s.end > start;
      if (spans.some((s) => s.kind === 'quiet' && overlaps(s))) continue;
      // A correction of exactly this word keeps its originals when replaced; a larger one would go.
      if (
        spans.some(
          (s) => s.kind === 'corrected' && overlaps(s) && !(s.start === start && s.end === end),
        )
      )
        continue;
      const { prev, next } = neighbours(text, start, end);
      if (this.learned.lookup(offer.key, prev, next) === offer.value) places.push({ start, end });
    }
    return places;
  }

  /**
   * The text with the learned correction at every place it applies (`learnedPlaces`), each marked as
   * corrected so the word as written stays one tap away. If an offer showed specific places,
   * they must still match before any replacement is made.
   */
  applyLearned(
    text: string,
    offer: { key: string; value: string },
    offeredPlaces?: readonly WordPlace[],
  ): Correction | null {
    const places = this.learnedPlaces(text, offer);
    if (!places.length) return null;
    if (
      offeredPlaces &&
      (places.length !== offeredPlaces.length ||
        places.some((p, i) => p.start !== offeredPlaces[i].start || p.end !== offeredPlaces[i].end))
    )
      return null;
    return this.replaced(
      text,
      places.map((p) => ({ ...p, text: offer.key, best: offer.value, learned: true })),
    );
  }

  /**
   * Replaces words (sorted, not overlapping) and marks each as corrected; the other remembered
   * places move by the length changes before them, places on a replaced word go.
   */
  private replaced(
    text: string,
    changes: readonly {
      start: number;
      end: number;
      text: string;
      best: string;
      candidates?: readonly string[];
      learned?: boolean;
    }[],
  ): Correction {
    const old = this.spans();
    let out = '';
    let at = 0;
    const added: Span[] = [];
    for (const w of changes) {
      out += text.slice(at, w.start);
      const before = old.find(
        (s) => s.kind === 'corrected' && s.start === w.start && s.end === w.end,
      );
      added.push({
        start: out.length,
        end: out.length + w.best.length,
        kind: 'corrected',
        originals: unique([w.text, ...(before?.originals ?? []), ...(w.candidates ?? [])], w.best),
        ...(w.learned ? { learned: true } : {}),
      });
      out += w.best;
      at = w.end;
    }
    out += text.slice(at);
    const moved = old.flatMap((s) => {
      if (changes.some((w) => w.start < s.end && s.start < w.end)) return [];
      const delta = changes
        .filter((w) => w.end <= s.start)
        .reduce((d, w) => d + w.best.length - (w.end - w.start), 0);
      return [{ ...s, start: s.start + delta, end: s.end + delta }];
    });
    return { text: out, spans: [...moved, ...added].sort((a, b) => a.start - b.start) };
  }

  /** The remembered places as they are, and a way to set them (for a whole-text change and its undo). */
  snapshot(): readonly Span[] {
    return this.spans();
  }

  restore(spans: readonly Span[]): void {
    this.pending = null;
    this.spans.set(spans);
  }

  /** Suggestions off (Negar unchecked): nothing is marked. */
  pause(): void {
    clearTimeout(this.timer);
    this.version++;
    this.raw.set([]);
    this.paused.set(true);
  }

  /**
   * Forgets everything and returns a function that brings the remembered places back (for an undo
   * of Clear, together with the text they belong to).
   */
  reset(): () => void {
    this.pending = null;
    const spans = this.spans();
    this.pause();
    this.spans.set([]);
    this.more.set(new Map());
    return () => this.spans.set(spans);
  }

  private request(colloquial = this.settings.colloquial()): SuggestRequest {
    return {
      learned: this.settings.learn() ? this.learned.table() : undefined,
      colloquial,
      marking: this.settings.marking(),
    };
  }

  /** The user starts changing a word: remember which, if it was marked or corrected. */
  private track(old: string, edit: TextEdit): void {
    if (!this.settings.learn()) return;
    const inside = (s: { start: number; end: number }) =>
      s.start <= edit.start && edit.oldEnd <= s.end;
    const p = this.pending;
    if (p && inside(p)) return;
    // Leaving the word: learn it from the text as it is now (its place follows every edit).
    if (p) this.learnPending(old.slice(p.start, p.end));
    this.pending = null;
    const correction = this.spans().find((s) => s.kind === 'corrected' && inside(s));
    const word = this.words().find(
      (w) => inside(w) && old.slice(w.start, w.end) === w.text && (w.kind || w.corrected),
    );
    const at = correction ?? word;
    // A number says nothing about how a word is written, as a gap.
    if (!at || correction?.number || (!correction && word!.kind === 'gap')) return;
    const key = correction?.originals?.[0] ?? word!.text;
    this.pending = {
      key,
      context: neighbours(old, at.start, at.end),
      start: at.start,
      end: at.end,
    };
  }

  /**
   * Keeps the place of the word being changed in step with the edit. A space or punctuation typed
   * right after it finishes the word: it is learned at once, without the separator.
   */
  private movePending(edit: TextEdit, next: string, byUser: boolean): void {
    const p = this.pending;
    if (!p) return;
    if (!byUser && edit.start < p.end && edit.oldEnd > p.start) {
      // The app put something else there, such as a dictation: nothing the user corrected.
      this.pending = null;
      return;
    }
    const delta = edit.newEnd - edit.oldEnd;
    const inserted = next.slice(edit.start, edit.newEnd);
    if (edit.start === p.end && edit.oldEnd === p.end && inserted && !WORD_START.test(inserted)) {
      this.learnPending(next.slice(p.start, p.end));
      this.pending = null;
      return;
    }
    if (edit.oldEnd <= p.start && edit.start < p.start) {
      this.pending = { ...p, start: p.start + delta, end: p.end + delta };
    } else if (edit.start <= p.end) {
      this.pending = { ...p, end: Math.max(p.start, p.end + delta) };
    }
  }

  /**
   * Learns the word being changed, if it is now one other word. Stays for further typing. With
   * `word` the word is done (left, or a space typed after it): only then, or once picked in the bar,
   * is it offered for the other places, not half typed.
   */
  private learnPending(word?: string): void {
    const p = this.pending;
    if (!p || !this.settings.learn()) return;
    const value = word ?? this.text.slice(p.start, p.end);
    // Typing goes word by word; a picked or typed replacement may be several words.
    if (!value.trim() || (!p.chosen && /\s/.test(value))) return;
    // Compared as stored: a space typed right before the word joins its place but changes nothing.
    const learnedAs = value.trim();
    let q = p;
    if (learnedAs !== p.learnedAs) {
      this.learned.learn(p.key, value, p.context);
      q = { ...q, learnedAs };
    }
    // Learned back to the word itself (a correction forgotten): nothing to offer elsewhere.
    if (learnedAs === p.key) this.learnedOffer.set(null);
    else if ((word !== undefined || p.chosen) && learnedAs !== p.offeredAs) {
      this.learnedOffer.set({ key: p.key, value: learnedAs });
      q = { ...q, offeredAs: learnedAs };
    }
    if (this.pending === p && q !== p) this.pending = q;
  }
}

/** Numbers in words become digits, each marked with the words to go back to. */
function withDigits({ text, spans }: Correction): Correction {
  let out = '';
  let at = 0;
  const result: Span[] = [];
  const changes = numbersInWords(text);
  let k = 0;
  /** Keeps the spans up to `end`, without those inside a number. */
  const keep = (end: number) => {
    const delta = out.length - at;
    for (; k < spans.length && spans[k].start < end; k++)
      result.push({ ...spans[k], start: spans[k].start + delta, end: spans[k].end + delta });
  };
  for (const n of changes) {
    keep(n.start);
    out += text.slice(at, n.start);
    result.push({
      start: out.length,
      end: out.length + n.digits.length,
      kind: 'corrected',
      originals: [text.slice(n.start, n.end)],
      number: true,
    });
    out += n.digits;
    at = n.end;
    while (k < spans.length && spans[k].start < n.end) k++;
  }
  keep(text.length);
  return { text: out + text.slice(at), spans: result };
}

/** Where a number in digits stands, and its words. */
export type NumberPlace = readonly [start: number, end: number, words: string];

/** Where a word stands in the text. */
export interface WordPlace {
  readonly start: number;
  readonly end: number;
}

/** Words whose spellings searched on demand are kept. */
const MORE_CACHE = 200;

const WORD = '[\\p{L}\\p{M}\\u200c]+';
const WORD_START = /^[\p{L}\p{M}\p{N}\u200c]/u;
const BEFORE = new RegExp(`(${WORD})[ \\t\\u200c]+$`, 'u');
const AFTER = new RegExp(`^[ \\t\\u200c]+(${WORD})`, 'u');

/** The words right before and after a place, across spaces only (as Negar uses them). */
export function neighbours(text: string, start: number, end: number): Context {
  const prev = BEFORE.exec(text.slice(0, start))?.[1];
  const next = AFTER.exec(text.slice(end))?.[1];
  return { ...(prev ? { prev } : {}), ...(next ? { next } : {}) };
}

/** Whether a candidate key (see `keyOf`) is for written forms offered. */
const offersWritten = (key: string) => key.startsWith('+');

const isDoubt = (w: EditorWord) =>
  w.kind === 'uncertain' || w.kind === 'unknown' || w.kind === 'gap';

const isColloquial = (w: WordSuggestion) =>
  w.reasons.includes('colloquial') && (w.best !== w.text || w.candidates.length > 0);
