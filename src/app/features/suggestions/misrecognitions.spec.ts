import { TestBed } from '@angular/core/testing';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import type { MarkingLevel } from '../../core/domain';
import { AppSettings } from '../../core/settings/app-settings';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import fixture from './fixtures/misrecognitions.json';
import { SuggestionsStore } from './suggestions.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const suggester = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
beforeAll(() => suggester.suggest('سلام'));

function setup(level: MarkingLevel): SuggestionsStore {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [SuggestionsStore, { provide: WORD_SUGGESTER, useValue: suggester }],
  });
  TestBed.inject(AppSettings).marking.set(level);
  return TestBed.inject(SuggestionsStore);
}

/** Marks and offers for every sentence of the fixture at one marking level. */
async function run(level: MarkingLevel) {
  const store = setup(level);
  const missed: string[] = [];
  const falseMarks: string[] = [];
  const notOffered: string[] = [];
  let errors = 0;
  let meant = 0;
  for (const { text, errors: list } of fixture.cases) {
    store.update(text, 0);
    await wait(20);
    const wrong = new Map(list as [string, string | null][]);
    for (const word of store.words()) {
      const marked = word.kind === 'uncertain' || word.kind === 'unknown';
      if (!wrong.has(word.text)) {
        if (marked) falseMarks.push(word.text);
        continue;
      }
      errors++;
      if (!marked) missed.push(word.text);
      const want = wrong.get(word.text);
      if (!want) continue;
      meant++;
      await store.expand(text, word);
      if (!store.at(text, word.start)?.options.includes(want)) notOffered.push(word.text);
    }
  }
  return { errors, meant, missed, falseMarks, notOffered };
}

describe('recognizer errors (fixture)', () => {
  it('marks reported dictionary-unknown words from a recorded dictation', async () => {
    const store = setup('unknown');
    const words = fixture.reportedUnknown.words;
    store.update(words.join('\n'), 0);

    await vi.waitFor(() => {
      expect(store.uncertainWords().map((word) => word.text)).toEqual(words);
    });
  });

  it('marks every error with "unknown words" and offers the word meant', async () => {
    const r = await run('unknown');
    expect(r.errors).toBe(11);
    expect(r.missed).toEqual([]);
    expect(r.falseMarks.length).toBeLessThanOrEqual(1);
    // Two plain letter errors at once (بنویصید) are still beyond the search.
    expect(r.notOffered).toEqual(['بنویصید']);
    expect(r.meant - r.notOffered.length).toBe(7);
  });

  it('marks fewer errors with "only words in doubt"', async () => {
    const r = await run('few');
    expect(r.errors - r.missed.length).toBeGreaterThanOrEqual(5);
    expect(r.missed.length).toBeGreaterThan(0);
    expect(r.falseMarks.length).toBeLessThanOrEqual(1);
  });
});
