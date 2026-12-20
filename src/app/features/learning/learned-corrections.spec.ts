import { TestBed } from '@angular/core/testing';
import { WORD_SUGGESTER } from '../../core/di/tokens';
import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { neighbours, SuggestionsStore } from '../suggestions/suggestions.store';
import { LEARNED_PREFS, LearnedCorrections, STORAGE_KEY } from './learned-corrections';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One adapter for all tests, its word list loaded once up front.
const suggester = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
beforeAll(() => suggester.suggest('سلام'));
afterEach(() => vi.restoreAllMocks());

/** Waits until the store offers the word at this offset of the text: its suggestions are in. */
const offered = (store: SuggestionsStore, text: string, offset: number) =>
  vi.waitFor(() => expect(store.at(text, offset)).not.toBeNull());

function setup(prefs = memoryStore({}), app = memoryStore({})) {
  TestBed.configureTestingModule({
    providers: [
      SuggestionsStore,
      { provide: WORD_SUGGESTER, useValue: suggester },
      { provide: LEARNED_PREFS, useValue: prefs },
      { provide: APP_PREFS, useValue: app },
    ],
  });
  return { learned: TestBed.inject(LearnedCorrections), store: TestBed.inject(SuggestionsStore) };
}

describe('LearnedCorrections', () => {
  it('looks up both neighbours, then one, then none, as in Negar', () => {
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    learned.learn('سد', 'سد بزرگ'.split(' ')[0], {});
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('صد');
    expect(learned.lookup('سد', 'و', 'بزرگ')).toBe('صد');
    expect(learned.lookup('سد', 'این', 'تومان')).toBe('صد');
    expect(learned.lookup('سد', 'این', 'بزرگ')).toBeUndefined();
  });

  it('forgets when the word itself is learned back, and on request', () => {
    const { learned } = setup();
    learned.learn('موزوع', 'موضوع', { prev: 'این' });
    expect(learned.size()).toBe(1);
    learned.learn('موزوع', 'موزوع', { prev: 'این' });
    expect(learned.size()).toBe(0);
    learned.learn('موزوع', 'موضوع');
    learned.remove(learned.list()[0]);
    expect(learned.size()).toBe(0);
  });

  it('forgets all entries of a learning step, even when the clock ticks during it', () => {
    let t = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => t++);
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    expect(learned.size()).toBe(3);
    learned.forget('سد', { prev: 'و', next: 'تومان' });
    expect(learned.lookup('سد', 'و', 'تومان')).toBeUndefined();
    expect(learned.size()).toBe(0);
  });

  it('keeps another learning step of the same correction from the same millisecond', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    learned.learn('سد', 'صد', { prev: 'این', next: 'دلار' });
    learned.forget('سد', { prev: 'و', next: 'تومان' });
    expect(learned.lookup('سد', 'و', 'تومان')).toBeUndefined();
    expect(learned.lookup('سد', 'این', 'دلار')).toBe('صد');
    expect(learned.size()).toBe(3);
  });

  it('forgets a step stored by older versions with split times, nothing else', async () => {
    const entry = (ctx: { prev?: string; next?: string }, updatedAt: number, value = 'صد') => ({
      key: 'سد',
      ...ctx,
      value,
      updatedAt,
      hits: 1,
    });
    const stored = [
      entry({ prev: 'و', next: 'تومان' }, 1000),
      entry({ prev: 'و' }, 1001),
      entry({ next: 'تومان' }, 1001),
      entry({ prev: 'این', next: 'دلار' }, 2000),
      entry({}, 3000, 'سدّ'),
    ];
    const prefs = memoryStore({ [STORAGE_KEY]: JSON.stringify({ version: 1, entries: stored }) });
    const { learned } = setup(prefs);
    await learned.ready;
    learned.forget('سد', { prev: 'و', next: 'تومان' });
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('سدّ');
    expect(learned.lookup('سد', 'این', 'دلار')).toBe('صد');
    expect(learned.size()).toBe(2);
  });

  it('keeps the step of an entry through export and import', () => {
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    const json = learned.exportJSON();
    learned.clear();
    learned.importJSON(json);
    learned.forget('سد', { prev: 'و', next: 'تومان' });
    expect(learned.size()).toBe(0);
  });

  it('stores on the device and loads again', async () => {
    const prefs = memoryStore({});
    setup(prefs).learned.learn('موزوع', 'موضوع', { prev: 'این' });
    await wait(0);
    expect(JSON.parse((await prefs.get(STORAGE_KEY))!).entries[0]).toMatchObject({
      key: 'موزوع',
      prev: 'این',
      value: 'موضوع',
    });
    TestBed.resetTestingModule();
    const again = setup(prefs).learned;
    await again.ready;
    expect(again.lookup('موزوع', 'این')).toBe('موضوع');
  });

  it('exports and imports in Negar’s format, newer entries winning', () => {
    const { learned } = setup();
    learned.learn('موزوع', 'موضوع', { prev: 'این' });
    const json = JSON.parse(learned.exportJSON());
    expect(json).toMatchObject({ format: 'pinglish-corrections', version: 1 });
    learned.clear();
    expect(learned.importJSON(JSON.stringify(json))).toBe(1);
    expect(learned.lookup('موزوع', 'این')).toBe('موضوع');
    // A Negar export and a plain object are fine too; anything else is refused.
    expect(learned.importJSON(JSON.stringify({ salam: 'سلام' }))).toBe(1);
    const old = { ...json.entries[0], value: 'قدیمی', updatedAt: 1 };
    expect(learned.importJSON(JSON.stringify({ ...json, entries: [old] }))).toBe(0);
    expect(() => learned.importJSON('[1, 2]')).toThrow();
  });
});

describe('LearnedCorrections review fixes', () => {
  it('writes the merged dictionary when a correction arrives while loading', async () => {
    const prefs = memoryStore({});
    const first = setup(prefs).learned;
    first.learn('موزوع', 'موضوع');
    await wait(0);
    TestBed.resetTestingModule();
    let release!: () => void;
    const slow = {
      get: async (k: string) => {
        await new Promise<void>((r) => (release = r));
        return prefs.get(k);
      },
      set: (k: string, v: string) => prefs.set(k, v),
    };
    const second = setup(slow as typeof prefs).learned;
    second.learn('سد', 'صد', { prev: 'و' });
    release();
    await second.ready;
    await wait(0);
    const stored = JSON.parse((await prefs.get(STORAGE_KEY))!).entries.map(
      (e: { key: string }) => e.key,
    );
    expect(stored).toEqual(expect.arrayContaining(['موزوع', 'سد']));
  });

  it('refuses exports of another format or version', () => {
    const { learned } = setup();
    const entries = [{ key: 'سد', value: 'صد' }];
    expect(() =>
      learned.importJSON(JSON.stringify({ format: 'other', version: 1, entries })),
    ).toThrow();
    expect(() =>
      learned.importJSON(JSON.stringify({ format: 'pinglish-corrections', version: 99, entries })),
    ).toThrow();
    expect(learned.size()).toBe(0);
  });

  it('forgets only the rule that applied, not other rules for the word', () => {
    const { learned } = setup();
    learned.importJSON(JSON.stringify({ سد: 'سدّ' }));
    learned.learn('سد', 'صد', { next: 'تومان' });
    learned.forget('سد', { prev: 'و', next: 'تومان' });
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('سدّ');
    expect(learned.size()).toBe(1);
  });

  it('edits an item without overwriting rules of another learning step', () => {
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    learned.learn('سد', 'سدّ', { prev: 'و', next: 'آب' });
    // The second step owns the rule after و alone.
    expect(learned.lookup('سد', 'و')).toBe('سدّ');
    const first = learned.items().find((i) => i.value === 'صد')!;
    expect(learned.edit(first.entries, { key: 'سد', value: 'صدِ', prev: 'و', next: 'تومان' })).toBe(
      'ok',
    );
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('صدِ');
    expect(learned.lookup('سد', undefined, 'تومان')).toBe('صدِ');
    expect(learned.lookup('سد', 'و')).toBe('سدّ');
  });

  it('refuses an edit onto a word and neighbours another correction holds', () => {
    const { learned } = setup();
    learned.learn('سد', 'صد', { prev: 'و' });
    learned.learn('سد', 'سدّ', { prev: 'آن' });
    const before = learned.snapshot();
    const first = learned.items().find((i) => i.value === 'صد')!;
    expect(learned.edit(first.entries, { key: 'سد', value: 'صد', prev: 'آن' })).toBe('taken');
    expect(learned.snapshot()).toBe(before);
  });
});

describe('learning in the editor', () => {
  it('finds the neighbouring words across spaces only', () => {
    expect(neighbours('و سد تومان', 2, 4)).toEqual({ prev: 'و', next: 'تومان' });
    expect(neighbours('داد. سد', 5, 7)).toEqual({});
  });

  it('learns a picked variant after a pause and applies it to the next dictation', async () => {
    const { learned, store } = setup();
    const before = 'و سد تومان';
    store.update(before, 0);
    await offered(store, before, 3);
    const after = 'و صد تومان';
    store.edited(before, after, true);
    store.update(after, 0);
    await vi.waitFor(() => expect(learned.lookup('سد', 'و', 'تومان')).toBe('صد'));
    const next = await store.correct('و سد تومان');
    expect(next.text).toBe('و صد تومان');
    expect(next.spans[0]).toMatchObject({
      learned: true,
      originals: expect.arrayContaining(['سد']),
    });
  });

  it('learns a retyped word when a space follows it before the pause', async () => {
    const { learned, store } = setup();
    const before = 'و سد تومان';
    store.update(before, 0);
    await offered(store, before, 3);
    const steps = ['و  تومان', 'و ص تومان', 'و صد تومان', 'و صد  تومان', 'و صد ب تومان'];
    let old = before;
    for (const next of steps) {
      store.edited(old, next, true);
      old = next;
    }
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('صد');
  });

  it('forgets a learned correction when the word is kept as it was', async () => {
    const { learned, store } = setup();
    learned.learn('سد', 'صد', { prev: 'و', next: 'تومان' });
    const correction = await store.correct('و سد تومان');
    store.edited('', correction.text, false);
    store.place(correction, 0);
    store.update(correction.text, 0);
    await offered(store, correction.text, 3);
    const word = store.at(correction.text, 3)!;
    expect(word.reasons).toEqual(['learned']);
    store.keep(word);
    expect(learned.lookup('سد', 'و', 'تومان')).toBeUndefined();
  });

  it('learns nothing with learning turned off', async () => {
    const { learned, store } = setup(memoryStore({}), memoryStore({ 'text.learn': 'false' }));
    await TestBed.inject(AppSettings).ready;
    const before = 'و سد تومان';
    store.update(before, 0);
    await offered(store, before, 3);
    const after = 'و صد تومان';
    store.edited(before, after, true);
    store.update(after, 0);
    // The pause is over (it would learn here) once the suggestions for the new text are in.
    await offered(store, after, 3);
    expect(learned.size()).toBe(0);
  });
});
