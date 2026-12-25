import { TestBed } from '@angular/core/testing';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import { AppSettings } from '../../core/settings/app-settings';
import { LearnedCorrections } from '../learning/learned-corrections';
import type { WordSuggester, WordSuggestion } from '../../core/domain';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { markPieces } from './marks';
import { SuggestionsStore } from './suggestions.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Without the context model: these tests are about the store, not about corpus statistics.
function setup(
  suggester: WordSuggester = new NegarWordSuggesterAdapter(undefined, { contextModel: false }),
) {
  TestBed.configureTestingModule({
    providers: [SuggestionsStore, { provide: WORD_SUGGESTER, useValue: suggester }],
  });
  return TestBed.inject(SuggestionsStore);
}

/** Inserts a transcript as the transcriber does and waits for the suggestions. */
async function dictate(store: SuggestionsStore, segment: string): Promise<string> {
  const correction = await store.correct(segment);
  store.edited('', correction.text, false);
  store.place(correction, 0);
  store.update(correction.text, 0);
  await wait(20);
  return correction.text;
}

async function analyze(store: SuggestionsStore, text: string) {
  store.update(text, 0);
  await wait(20);
}

describe('SuggestionsStore', () => {
  it('applies the likely spelling and still offers what the recognizer wrote', async () => {
    const store = setup();
    const text = await dictate(store, 'این موزوع مهم است');
    expect(text).toBe('این موضوع مهم است');
    const word = store.at(text, 5)!;
    expect(word).toMatchObject({ text: 'موضوع', corrected: true, kind: 'corrected' });
    expect(word.options[0]).toBe('موزوع');
  });

  it('writes numbers in digits when asked to, marked and one tap away from the words', async () => {
    const store = setup();
    const said = 'این موزوع در سال هزار و نهصد و چهل موزوع شد';
    expect(await dictate(store, said)).toContain('هزار و نهصد و چهل'); // Off by default.
    TestBed.inject(AppSettings).setNumbers(true);
    const text = await dictate(store, said);
    expect(text).toBe('این موضوع در سال ۱۹۴۰ موضوع شد');
    const number = store.at(text, text.indexOf('۴'))!;
    expect(number).toMatchObject({
      text: '۱۹۴۰',
      kind: 'corrected',
      corrected: true,
      options: ['هزار و نهصد و چهل'],
    });
    // The places after the number still belong to their words.
    expect(store.at(text, text.lastIndexOf('موضوع') + 1)).toMatchObject({
      corrected: true,
      text: 'موضوع',
    });
    // Going back to the words, or to another number, teaches nothing.
    store.choose(text, number);
    const back = text.replace('۱۹۴۰', 'هزار و نهصد و چهل');
    store.edited(text, back, true);
    store.update(back, 0);
    await wait(20);
    const learned = TestBed.inject(LearnedCorrections);
    expect(learned.table().size).toBe(0);
    store.edited(back, `${back} `, true);
    expect(learned.table().size).toBe(0);
  });

  it('keeps a word in doubt as recognized and offers the other spelling first', async () => {
    const doubt = {
      start: 0,
      end: 3,
      text: 'عصر',
      best: 'اثر',
      candidates: ['اسر'],
      confidence: 0.6,
      reasons: ['homophone'],
      uncertain: true,
      known: true,
    } as const;
    const suggester = { suggest: async () => [doubt], candidates: async () => [] };
    const store = setup(suggester);
    const text = await dictate(store, 'عصر');
    expect(text).toBe('عصر');
    expect(store.at(text, 1)).toMatchObject({
      kind: 'uncertain',
      corrected: false,
      options: ['اثر', 'اسر'],
    });
  });

  it('offers a doubtful split and applies a certain half-space', async () => {
    const store = setup();
    const text = await dictate(store, 'هیچوقت خانه ها');
    expect(text).toBe('هیچوقت خانه\u200cها');
    expect(store.at(text, 2)).toMatchObject({ kind: 'uncertain', corrected: false });
    expect(store.at(text, 2)!.options).toContain('هیچ وقت');
  });

  it('writes out a doubtful colloquial word when the setting says so', async () => {
    const doubt = {
      start: 0,
      end: 4,
      text: 'دیگه',
      best: 'دیگر',
      candidates: [],
      confidence: 0.6,
      reasons: ['colloquial'],
      uncertain: true,
    } as const;
    const store = setup({ suggest: async () => [doubt], candidates: async () => [] });
    expect((await store.correct('دیگه')).text).toBe('دیگه');
    TestBed.inject(AppSettings).setColloquial('replace');
    expect((await store.correct('دیگه')).text).toBe('دیگر');
  });

  it('applies a learned correction even if the suggester is unsure', async () => {
    const learned = {
      start: 0,
      end: 3,
      text: 'عصر',
      best: 'اثر',
      candidates: [],
      confidence: 0.6,
      reasons: ['learned'],
      uncertain: true,
    } as const;
    const suggester = { suggest: async () => [learned], candidates: async () => [] };
    expect(await dictate(setup(suggester), 'عصر')).toBe('اثر');
  });

  it('remembers a correction only where it was made', async () => {
    const store = setup();
    const text = await dictate(store, 'موزوع و موضوع');
    expect(text).toBe('موضوع و موضوع');
    expect(store.at(text, 1)?.corrected).toBe(true);
    expect(store.at(text, 10)).toMatchObject({ text: 'موضوع', corrected: false, kind: null });
  });

  it('keeps colloquial words as spoken and offers the written form', async () => {
    const store = setup();
    const text = await dictate(store, 'دیگه نیومدی');
    expect(text).toBe('دیگه نیومدی');
    expect(store.at(text, 2)).toMatchObject({ kind: null, options: ['دیگر'] });
    expect(store.uncertainCount()).toBe(0);
  });

  it('marks words in doubt and counts them', async () => {
    const store = setup();
    await analyze(store, 'سد تومان');
    expect(store.at('سد تومان', 1)).toMatchObject({ kind: 'uncertain', options: ['صد'] });
    expect(store.uncertainCount()).toBe(1);
  });

  it('keeps a word only at its place', async () => {
    const store = setup();
    const text = 'سد تومان، سد بزرگ';
    await analyze(store, text);
    store.keep(store.at(text, 1)!);
    expect(store.at(text, 1)?.kind).toBeNull();
    expect(store.at(text, 11)?.kind).toBe('uncertain');
  });

  it('does not mark a word the user typed, but still analyzes the others', async () => {
    const store = setup();
    const before = 'صد تومان و سد بزرگ';
    const after = 'سد تومان و سد بزرگ';
    store.edited(before, after, true);
    await analyze(store, after);
    expect(store.at(after, 1)?.kind).toBeNull();
    expect(store.at(after, 12)?.kind).toBe('uncertain');
  });

  it('moves remembered places along with edits before them and drops changed words', async () => {
    const store = setup();
    const text = await dictate(store, 'این موزوع');
    const longer = 'ببین ' + text;
    store.edited(text, longer, true);
    await analyze(store, longer);
    expect(store.at(longer, 10)?.corrected).toBe(true);
    const changed = longer.replace('موضوع', 'موضوعی');
    store.edited(longer, changed, true);
    await analyze(store, changed);
    expect(store.at(changed, 10)?.corrected ?? false).toBe(false);
  });

  it('leaves the last word alone when the next dictation starts on a new line', async () => {
    const store = setup();
    const text = await dictate(store, 'این موزوع');
    const next = text + '\nکتاب';
    store.edited(text, next, false);
    await analyze(store, next);
    expect(store.at(next, 6)?.corrected).toBe(true);
  });

  it('only shows the result for the latest text and ignores stale offsets', async () => {
    const calls: string[] = [];
    const store = setup({
      suggest: async (text: string) => {
        calls.push(text);
        return [
          {
            start: 0,
            end: 2,
            text: 'سد',
            best: 'سد',
            candidates: ['صد'],
            confidence: 0.3,
            reasons: ['homophone'],
            uncertain: true,
          } satisfies WordSuggestion,
        ];
      },
      candidates: async () => [],
    });
    store.update('سد', 10);
    store.update('سد بزرگ', 10);
    await wait(40);
    expect(calls).toEqual(['سد بزرگ']);
    expect(store.at('صد بزرگ', 1)).toBeNull();
  });

  it('leaves the text alone when the word list cannot load', async () => {
    const store = setup({
      suggest: () => Promise.reject(new Error('offline')),
      candidates: () => Promise.reject(new Error('offline')),
    });
    expect(await store.correct('موزوع')).toEqual({ text: 'موزوع', spans: [] });
    await analyze(store, 'موزوع');
    expect(store.words()).toEqual([]);
  });

  it('brings corrections and kept words back with an undo of reset', async () => {
    const store = setup();
    const text = await dictate(store, 'موزوع و سد');
    store.keep(store.at(text, text.length - 1)!);
    const restore = store.reset();
    await analyze(store, text);
    expect(store.at(text, 1)?.corrected ?? false).toBe(false);
    restore();
    await analyze(store, text);
    expect(store.at(text, 1)).toMatchObject({ corrected: true, options: ['موزوع'] });
    expect(store.at(text, text.length - 1)?.kind).toBeNull();
  });

  it('pauses: nothing is marked; reset forgets everything', async () => {
    const store = setup();
    await analyze(store, 'سد تومان');
    store.pause();
    expect(store.words()).toEqual([]);
    const text = await dictate(store, 'موزوع');
    store.reset();
    await analyze(store, text);
    expect(store.at(text, 1)?.corrected ?? false).toBe(false);
  });
});

describe('SuggestionsStore marking levels', () => {
  const nonsense = 'او زنبلیک گفت';

  it('marks a word that is not in the dictionary, with or without suggestions', async () => {
    const store = setup();
    TestBed.inject(AppSettings).marking.set('unknown');
    await analyze(store, nonsense);
    // Nothing to offer: marked as unknown; with suggestions: in doubt.
    expect(store.at(nonsense, 5)).toMatchObject({ known: false, kind: 'unknown', options: [] });
    await analyze(store, 'او کیوشنتر گفت');
    expect(store.at('او کیوشنتر گفت', 5)).toMatchObject({ known: false, kind: 'uncertain' });
    await analyze(store, nonsense);
    expect(store.uncertainIn(nonsense).map((w) => w.text)).toEqual(['زنبلیک']);
    expect(store.nextUncertain(nonsense, 0)?.text).toBe('زنبلیک');
  });

  it('marks an unknown word without suggestions in its own way', async () => {
    const store = setup({
      suggest: async (text) => [
        {
          start: 0,
          end: text.length,
          text,
          best: text,
          candidates: [],
          confidence: 0.8,
          reasons: ['unknown'],
          uncertain: true,
          known: false,
        },
      ],
      candidates: async () => [],
    });
    await analyze(store, 'زرتوپ');
    expect(store.at('زرتوپ', 1)).toMatchObject({ kind: 'unknown', options: [] });
    expect(store.uncertainCount()).toBe(1);
  });

  it('marks only words in doubt at the level "few"', async () => {
    const store = setup();
    TestBed.inject(AppSettings).marking.set('few');
    for (const text of [nonsense, 'او کیوشنتر گفت']) {
      await analyze(store, text);
      expect(store.at(text, 5)?.kind, text).toBeNull();
    }
    expect(store.uncertainCount()).toBe(0);
  });

  it('records how long the last check of the text took', async () => {
    const store = setup();
    expect(store.lastCheck()).toBeNull();
    await analyze(store, 'امروز صبح به بیمرستن رفتم');
    expect(store.lastCheck()).toMatchObject({ words: 5, marking: 'unknown' });
    expect(store.lastCheck()!.ms).toBeGreaterThanOrEqual(0);
  });
});

describe('SuggestionsStore for any word', () => {
  it('opens a word that looks right and searches its spellings on demand', async () => {
    const asked: string[] = [];
    const negar = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
    const store = setup({
      suggest: (text, request) => negar.suggest(text, request),
      candidates: (word, request) => {
        asked.push(word);
        return negar.candidates(word, request);
      },
    });
    const text = 'این سد بزرگ است';
    await analyze(store, text);
    expect(asked).toEqual([]);
    const word = store.at(text, 13)!;
    expect(word).toMatchObject({ text: 'است', kind: null });
    await store.expand(text, word);
    await store.expand(text, word);
    expect(asked).toEqual(['است']);
    expect(store.isSearching(text, word)).toBe(false);
    expect(store.at(text, 5)!.options).toContain('صد');
  });

  it('searches again for spellings when the suggester improved, and checks the text again', async () => {
    let improve = () => undefined as void;
    let warm = false;
    const suggested: string[] = [];
    const asked: string[] = [];
    let release: (() => void) | undefined;
    const store = setup({
      suggest: async (text) => {
        suggested.push(text);
        const word: WordSuggestion = {
          ...{ start: 0, end: text.length, text, best: text, candidates: [] },
          ...{ confidence: 1, reasons: [], uncertain: false, known: true },
        };
        return [word];
      },
      candidates: async () => {
        const cold = !warm;
        asked.push(cold ? 'cold' : 'warm');
        if (cold) await new Promise<void>((r) => (release = r));
        return cold ? ['سرد'] : ['گرم'];
      },
      onImproved: (listener) => void (improve = listener),
    });
    const text = 'کتاب';
    const word = { start: 0, end: 4, text };
    await analyze(store, text);
    // A search still running when the suggester improves is not kept: it runs once more.
    const search = store.expand(text, word);
    await wait(0);
    warm = true;
    improve();
    release!();
    await search;
    expect(asked).toEqual(['cold', 'warm']);
    expect(store.at(text, 1)!.options).toContain('گرم');
    expect(store.at(text, 1)!.options).not.toContain('سرد');
    // The text is checked again after the usual pause, not at once.
    expect(suggested.length).toBe(1);
    await wait(350);
    expect(suggested.length).toBe(2);
  });

  it('keeps the word as it is when the search fails', async () => {
    const store = setup({
      suggest: async () => [],
      candidates: () => Promise.reject(new Error('offline')),
    });
    await store.expand('کتاب', { start: 0, end: 4, text: 'کتاب' });
    expect(store.isSearching('کتاب', { start: 0, end: 4, text: 'کتاب' })).toBe(false);
  });

  it('searches again when written forms are no longer offered', async () => {
    const asked: boolean[] = [];
    const store = setup({
      suggest: async () => [],
      candidates: async (_word, request) => {
        asked.push(request?.colloquial ?? true);
        return request?.colloquial === false ? [] : ['دیگر'];
      },
    });
    const settings = TestBed.inject(AppSettings);
    const word = { start: 0, end: 4, text: 'دیگه' };
    await store.expand('دیگه', word);
    settings.colloquial.set('keep');
    await store.expand('دیگه', word);
    expect(asked).toEqual([true, false]);
    settings.colloquial.set('offer');
    await store.expand('دیگه', word);
    expect(asked).toEqual([true, false]);
  });

  it('learns a replacement of several words picked or typed in the bar', async () => {
    const store = setup();
    const learned = TestBed.inject(LearnedCorrections);
    const text = 'من هیچوقت رفتم';
    await analyze(store, text);
    const word = store.at(text, 5)!;
    store.choose(text, word);
    const next = 'من هیچ وقت رفتم';
    store.edited(text, next, true);
    await analyze(store, next);
    expect(learned.lookup('هیچوقت', 'من', 'رفتم')).toBe('هیچ وقت');
  });

  it('checks again when the learned corrections change during a check', async () => {
    const waiting: (() => void)[] = [];
    const releaseAll = () => waiting.splice(0).forEach((r) => r());
    const negar = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
    const store = setup({
      suggest: async (text, request) => {
        const words = await negar.suggest(text, request);
        if (request?.scan) await new Promise<void>((r) => waiting.push(r));
        return words;
      },
      candidates: async () => [],
    });
    const learned = TestBed.inject(LearnedCorrections);
    learned.learn('سد', 'سدّ');
    store.update('سد', 0);
    await wait(10);
    // Deleted in the settings while the check runs: its answer is outdated.
    learned.clear();
    for (let i = 0; i < 5; i++) {
      releaseAll();
      await wait(10);
    }
    expect(store.words().map((w) => [w.text, w.reasons.includes('learned')])).toEqual([
      ['سد', false],
    ]);
  });

  it('learns a word typed over one that was not marked', async () => {
    const store = setup();
    const learned = TestBed.inject(LearnedCorrections);
    const text = 'من به خانه رفتم';
    await analyze(store, text);
    const word = store.at(text, 7)!;
    expect(word.kind).toBeNull();
    store.choose(text, word);
    const next = 'من به خامه رفتم';
    store.edited(text, next, true);
    await analyze(store, next);
    expect(learned.lookup('خانه', 'به', 'رفتم')).toBe('خامه');
  });

  it('does not learn a deleted correction again while the word is still being typed', async () => {
    const store = setup();
    const learned = TestBed.inject(LearnedCorrections);
    const text = 'من به خانه رفتم';
    await analyze(store, text);
    store.choose(text, store.at(text, 7)!);
    const next = 'من به خامه رفتم';
    store.edited(text, next, true);
    await analyze(store, next);
    expect(learned.lookup('خانه', 'به', 'رفتم')).toBe('خامه');

    // Deleted in the settings: the changed corrections check the same text again.
    learned.clear();
    await analyze(store, next);
    expect(learned.lookup('خانه', 'به', 'رفتم')).toBeUndefined();

    // Typing on in the word is a new correction: learned again.
    const more = 'من به خامهٔ رفتم';
    store.edited(next, more, true);
    await analyze(store, more);
    expect(learned.lookup('خانه', 'به', 'رفتم')).toBe('خامهٔ');
  });

  it('does not learn a deleted correction again when a space is typed before the word', async () => {
    const store = setup();
    const learned = TestBed.inject(LearnedCorrections);
    const text = 'من به خانه رفتم';
    await analyze(store, text);
    store.choose(text, store.at(text, 7)!);
    const next = 'من به خامه رفتم';
    store.edited(text, next, true);
    await analyze(store, next);
    learned.clear();
    await analyze(store, next);

    const spaced = 'من به  خامه رفتم';
    store.edited(next, spaced, true);
    await analyze(store, spaced);
    expect(learned.lookup('خانه', 'به', 'رفتم')).toBeUndefined();
  });

  describe('a learned correction elsewhere', () => {
    const text = 'من به خانه رفتم و او به خانه آمد و در خانه ماند';
    const next = 'من به خامه رفتم و او به خانه آمد و در خانه ماند';

    async function learnFirst(store: SuggestionsStore) {
      await analyze(store, text);
      store.choose(text, store.at(text, 7)!);
      store.edited(text, next, true);
      await analyze(store, next);
    }

    it('offers the places where the learned correction applies, not the others', async () => {
      const store = setup();
      await learnFirst(store);
      const offer = store.learnedOffer()!;
      expect(offer).toEqual({ key: 'خانه', value: 'خامه' });
      // Same previous word (به): applies. Other neighbours (در … ماند): the rule does not apply.
      const places = store.learnedPlaces(next, offer);
      expect(places.map((p) => next.slice(p.start, p.end))).toEqual(['خانه']);
      expect(places[0].start).toBe(next.indexOf('به خانه آمد') + 3);
    });

    it('changes nothing until the offer is accepted', async () => {
      const store = setup();
      await learnFirst(store);
      // Declined (the offer is not applied): the other places stay as they are.
      expect(store.at(next, next.indexOf('خانه آمد') + 1)?.text).toBe('خانه');
    });

    it('applies it only at those places and keeps the rest of the text', async () => {
      const store = setup();
      await learnFirst(store);
      const change = store.applyLearned(next, store.learnedOffer()!)!;
      expect(change.text).toBe('من به خامه رفتم و او به خامه آمد و در خانه ماند');
      const at = change.text.indexOf('خامه آمد');
      expect(change.spans).toContainEqual(
        expect.objectContaining({ start: at, end: at + 4, kind: 'corrected', originals: ['خانه'] }),
      );
    });

    it('leaves a word the user kept', async () => {
      const store = setup();
      await learnFirst(store);
      const start = next.indexOf('خانه آمد');
      store.keep({ start, end: start + 4 });
      expect(store.learnedPlaces(next, store.learnedOffer()!)).toEqual([]);
      expect(store.applyLearned(next, store.learnedOffer()!)).toBeNull();
    });

    it('does not offer a split again at its own place', async () => {
      const store = setup();
      const two = 'من به خانه رفتم و او به خانه آمد';
      await analyze(store, two);
      store.choose(two, store.at(two, 7)!);
      // The new value holds the word itself; that place is the user's, not offered again.
      const split = 'من به در خانه رفتم و او به خانه آمد';
      store.edited(two, split, true);
      await analyze(store, split);
      const offer = store.learnedOffer()!;
      expect(offer).toEqual({ key: 'خانه', value: 'در خانه' });
      expect(store.applyLearned(split, offer)?.text).toBe('من به در خانه رفتم و او به در خانه آمد');
    });

    it('offers a retyped word only once it is done, not half typed', async () => {
      const store = setup();
      const typed = 'خاست برود و خاست برود';
      await analyze(store, typed);
      const half = 'خواس برود و خاست برود';
      store.edited(typed, half, true);
      await analyze(store, half);
      expect(store.learnedOffer()).toBeNull();
      const whole = 'خواست برود و خاست برود';
      store.edited(half, whole, true);
      await analyze(store, whole);
      expect(store.learnedOffer()).toBeNull();
      // A space after the word finishes it.
      const spaced = 'خواست  برود و خاست برود';
      store.edited(whole, spaced, true);
      expect(store.learnedOffer()).toEqual({ key: 'خاست', value: 'خواست' });
      expect(store.applyLearned(spaced, store.learnedOffer()!)?.text).toBe(
        'خواست  برود و خواست برود',
      );
    });

    it('leaves a word inside an earlier correction of several words', async () => {
      const store = setup();
      const learned = TestBed.inject(LearnedCorrections);
      const text = 'هیچ وقت آمد و وقت رفت';
      store.edited('', text, false);
      store.place(
        { text, spans: [{ start: 0, end: 7, kind: 'corrected', originals: ['هیچوقت'] }] },
        0,
      );
      learned.learn('وقت', 'زمان');
      const offer = { key: 'وقت', value: 'زمان' };
      expect(store.learnedPlaces(text, offer)).toEqual([{ start: 14, end: 17 }]);
      const change = store.applyLearned(text, offer)!;
      expect(change.text).toBe('هیچ وقت آمد و زمان رفت');
      expect(change.spans).toContainEqual(
        expect.objectContaining({ start: 0, end: 7, originals: ['هیچوقت'] }),
      );
    });

    it('offers nothing when the word is learned back as it was', async () => {
      const store = setup();
      await learnFirst(store);
      store.edited(next, text, true);
      await analyze(store, text);
      expect(store.learnedOffer()).toBeNull();
    });
  });

  describe('gaps', () => {
    /** A transcript with a gap, inserted as the transcriber does. */
    async function withGap(store: SuggestionsStore, text: string) {
      store.edited('', text, false);
      store.placeGaps(gapsIn(text), 0);
      await analyze(store, text);
    }
    const gapsIn = (text: string) => [...text.matchAll(/…/gu)].map((m) => m.index);

    it('marks a gap, counts it among the words in doubt and offers nothing to pick', async () => {
      const store = setup();
      const text = 'در سال … درصد';
      await withGap(store, text);
      expect(store.at(text, 7)).toMatchObject({ text: '…', kind: 'gap', options: [] });
      expect(store.uncertainWords().map((w) => w.text)).toEqual(['…']);
      expect(store.nextUncertain(text, 0)?.start).toBe(7);
      expect(markPieces(text, store.words())).toContainEqual({ text: '…', kind: 'gap' });
    });

    it('drops the mark once the gap is filled in, and learns nothing from it', async () => {
      const store = setup();
      const learned = TestBed.inject(LearnedCorrections);
      const text = 'در سال … درصد';
      await withGap(store, text);
      store.choose(text, store.at(text, 7)!);
      const next = 'در سال ۱۹۷۶ درصد';
      store.edited(text, next, true);
      await analyze(store, next);
      expect(store.words().some((w) => w.kind === 'gap')).toBe(false);
      expect(learned.size()).toBe(0);
    });

    it('drops the mark when the gap is kept', async () => {
      const store = setup();
      const text = 'ساعت … دقیقه';
      await withGap(store, text);
      store.keep(store.at(text, 5)!);
      expect(store.uncertainCount()).toBe(0);
    });

    it('shows a gap when the scan of the text fails, and hides it while paused', async () => {
      const store = setup({
        suggest: async () => {
          throw new Error('word list missing');
        },
        candidates: async () => [],
      });
      const text = 'ساعت … دقیقه';
      await withGap(store, text);
      expect(store.at(text, 5)).toMatchObject({ kind: 'gap' });
      store.pause();
      expect(store.uncertainCount()).toBe(0);
      await analyze(store, text);
      expect(store.uncertainCount()).toBe(1);
    });

    it('follows the text when words are typed before the gap', async () => {
      const store = setup();
      const text = 'ساعت … دقیقه';
      await withGap(store, text);
      const next = `امروز ${text}`;
      store.edited(text, next, true);
      await analyze(store, next);
      expect(store.at(next, 11)).toMatchObject({ start: 11, kind: 'gap' });
    });
  });
});

describe('markPieces', () => {
  it('cuts the text into marked words and the rest, with a final zero-width space', async () => {
    const store = setup();
    const text = 'این سد\n';
    await analyze(store, text);
    expect(markPieces(text, store.words())).toEqual([
      { text: 'این ', kind: null },
      { text: 'سد', kind: 'uncertain' },
      { text: '\n​', kind: null },
    ]);
  });

  it('skips words that no longer match the text', async () => {
    const store = setup();
    await analyze(store, 'سد');
    expect(markPieces('صد', store.words())).toEqual([{ text: 'صد​', kind: null }]);
  });
});
