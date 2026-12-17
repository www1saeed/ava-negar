import { TestBed } from '@angular/core/testing';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import type { WordSuggester, WordSuggestion } from '../../core/domain';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { markPieces } from './marks';
import { SuggestionsStore } from './suggestions.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function setup(suggester: WordSuggester = new NegarWordSuggesterAdapter()) {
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

  it('remembers a correction only where it was made', async () => {
    const store = setup();
    const text = await dictate(store, 'موزوع و موضوع');
    expect(text).toBe('موضوع و موضوع');
    expect(store.at(text, 1)?.corrected).toBe(true);
    expect(store.at(text, 10)).toBeNull();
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
    });
    store.update('سد', 10);
    store.update('سد بزرگ', 10);
    await wait(40);
    expect(calls).toEqual(['سد بزرگ']);
    expect(store.at('صد بزرگ', 1)).toBeNull();
  });

  it('leaves the text alone when the word list cannot load', async () => {
    const store = setup({ suggest: () => Promise.reject(new Error('offline')) });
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
