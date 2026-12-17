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

describe('SuggestionsStore', () => {
  it('applies the likely spelling and still offers what the recognizer wrote', async () => {
    const store = setup();
    const text = await store.correct('این موزوع مهم است');
    expect(text).toBe('این موضوع مهم است');
    store.update(text, 0);
    await wait(20);
    const word = store.at(text, 5)!;
    expect(word).toMatchObject({ text: 'موضوع', corrected: true, kind: 'corrected' });
    expect(word.options[0]).toBe('موزوع');
  });

  it('keeps colloquial words as spoken and offers the written form', async () => {
    const store = setup();
    expect(await store.correct('دیگه نیومدی')).toBe('دیگه نیومدی');
    store.update('دیگه نیومدی', 0);
    await wait(20);
    expect(store.at('دیگه نیومدی', 2)).toMatchObject({ kind: null, options: ['دیگر'] });
    expect(store.uncertainCount()).toBe(0);
  });

  it('marks words in doubt and counts them', async () => {
    const store = setup();
    store.update('سد تومان', 0);
    await wait(20);
    expect(store.at('سد تومان', 1)).toMatchObject({ kind: 'uncertain', options: ['صد'] });
    expect(store.uncertainCount()).toBe(1);
  });

  it('stops marking a word the user kept', async () => {
    const store = setup();
    store.update('سد تومان', 0);
    await wait(20);
    store.keep('سد');
    expect(store.at('سد تومان', 1)?.kind).toBeNull();
    expect(store.uncertainCount()).toBe(0);
  });

  it('forgets a correction the user kept, and everything on reset', async () => {
    const store = setup();
    const text = await store.correct('موزوع');
    store.update(text, 0);
    await wait(20);
    store.keep('موضوع');
    expect(store.at(text, 1)).toBeNull();
    store.reset();
    expect(store.words()).toEqual([]);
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
    expect(await store.correct('موزوع')).toBe('موزوع');
    store.update('موزوع', 0);
    await wait(20);
    expect(store.words()).toEqual([]);
  });

  it('pauses: nothing is marked', async () => {
    const store = setup();
    store.update('سد تومان', 0);
    await wait(20);
    store.pause();
    expect(store.words()).toEqual([]);
  });
});

describe('markPieces', () => {
  it('cuts the text into marked words and the rest, with a final zero-width space', async () => {
    const store = setup();
    const text = 'این سد\n';
    store.update(text, 0);
    await wait(20);
    expect(markPieces(text, store.words())).toEqual([
      { text: 'این ', kind: null },
      { text: 'سد', kind: 'uncertain' },
      { text: '\n​', kind: null },
    ]);
  });

  it('skips words that no longer match the text', async () => {
    const store = setup();
    store.update('سد', 0);
    await wait(20);
    expect(markPieces('صد', store.words())).toEqual([{ text: 'صد​', kind: null }]);
  });
});
