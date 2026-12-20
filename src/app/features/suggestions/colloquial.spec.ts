import { TestBed } from '@angular/core/testing';
import {
  AUDIO_FILE_PICKER,
  SPEECH_TO_TEXT_ENGINE,
  TEXT_NORMALIZER,
  WORD_SUGGESTER,
} from '../../core/di/tokens';
import { MockSpeechToTextAdapter } from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { TranscriberStore } from '../transcriber/transcriber.store';
import { LearnedCorrections, LEARNED_PREFS } from '../learning/learned-corrections';
import { SuggestionsStore } from './suggestions.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// One adapter for all tests, its word list loaded once up front: the short waits below then only
// cover the suggestion run, never the first load of the list.
const suggester = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
beforeAll(() => suggester.suggest('سلام'));

function setup(prefs: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    providers: [
      SuggestionsStore,
      TranscriberStore,
      { provide: WORD_SUGGESTER, useValue: suggester },
      { provide: APP_PREFS, useValue: memoryStore(prefs) },
      { provide: LEARNED_PREFS, useValue: memoryStore({}) },
      { provide: TEXT_NORMALIZER, useValue: new NegarNormalizerAdapter() },
      { provide: SPEECH_TO_TEXT_ENGINE, useValue: new MockSpeechToTextAdapter({ delayMs: 0 }) },
      { provide: AUDIO_FILE_PICKER, useValue: { pickAudioFile: async () => null } },
    ],
  });
  return {
    store: TestBed.inject(SuggestionsStore),
    transcriber: TestBed.inject(TranscriberStore),
    settings: TestBed.inject(AppSettings),
  };
}

describe('colloquial to written', () => {
  it('keeps colloquial words as spoken by default and writes them out when set', async () => {
    const { store, settings } = setup();
    expect((await store.correct('من دیگه نیومدی')).text).toBe('من دیگه نیومدی');
    settings.setColloquial('replace');
    const replaced = await store.correct('من دیگه نیومدی');
    expect(replaced.text).toBe('من دیگر نیامدی');
    expect(replaced.spans[0].originals).toContain('دیگه');
  });

  it('offers nothing for colloquial words when they are kept', async () => {
    const { store, settings } = setup();
    settings.setColloquial('keep');
    store.update('من دیگه نیومدی', 0);
    await wait(20);
    expect(store.colloquialCount()).toBe(0);
    settings.setColloquial('offer');
    store.update('من دیگه نیومدی', 0);
    await wait(20);
    expect(store.colloquialCount()).toBe(2);
  });

  it('remembers the setting on the device', async () => {
    const { settings } = setup({ 'text.colloquial': 'replace' });
    await settings.ready;
    expect(settings.colloquial()).toBe('replace');
  });

  it('remembers the marking level on the device, every unknown word by default', async () => {
    expect(setup().settings.marking()).toBe('unknown');
    TestBed.resetTestingModule();
    const { settings } = setup({ 'text.marking': 'few' });
    await settings.ready;
    expect(settings.marking()).toBe('few');
  });

  it('converts the whole text, typed words too, keeps other places and undoes', async () => {
    const { store, transcriber } = setup();
    const text = 'سد تومان دیگه نیومدی';
    transcriber.load(text, text);
    store.update(text, 0);
    await wait(20);
    // A word the user typed, and a corrected place before the colloquial words.
    store.restore([
      { start: 0, end: 2, kind: 'corrected', originals: ['صد'] },
      { start: 14, end: 20, kind: 'quiet' },
    ]);
    expect(store.colloquialCount()).toBe(2);

    const undo = await transcriber.toWritten();
    expect(transcriber.text()).toBe('سد تومان دیگر نیامدی');
    expect(store.snapshot()).toEqual([
      { start: 0, end: 2, kind: 'corrected', originals: ['صد'] },
      expect.objectContaining({ start: 9, end: 13, kind: 'corrected' }),
      expect.objectContaining({ start: 14, end: 20, kind: 'corrected' }),
    ]);
    store.update(transcriber.text(), 0);
    await wait(20);
    const written = store.at(transcriber.text(), 10)!;
    expect(written).toMatchObject({ text: 'دیگر', corrected: true });
    expect(written.options).toContain('دیگه');

    expect(undo!()).toBe(true);
    expect(transcriber.text()).toBe(text);
  });

  it('refuses the undo once the text changed again', async () => {
    const { transcriber } = setup();
    transcriber.editText('دیگه نیومدی');
    const undo = await transcriber.toWritten();
    transcriber.editText(transcriber.text() + ' است');
    expect(undo!()).toBe(false);
    expect(transcriber.text()).toBe('دیگر نیامدی است');
  });

  it('leaves known colloquial words entirely alone in Keep mode', async () => {
    const { store, settings } = setup();
    settings.setColloquial('keep');
    expect((await store.correct('من میخوام')).text).toBe('من میخوام');
    store.update('من دیگه میخوام', 0);
    await wait(20);
    expect(store.words().some((w) => w.text === 'دیگه' || w.text === 'میخوام')).toBe(false);
  });

  it('offers the spoken form for a conversion that became two words', async () => {
    const { store, transcriber } = setup();
    transcriber.load('این حقیقتیه', 'این حقیقتیه');
    await transcriber.toWritten();
    const text = transcriber.text();
    expect(text).toBe('این حقیقتی است');
    store.update(text, 0);
    await wait(20);
    const phrase = store.at(text, 12)!;
    expect(phrase).toMatchObject({ start: 4, end: 14, text: 'حقیقتی است', corrected: true });
    expect(phrase.options).toContain('حقیقتیه');
    expect(store.at(text, 6)).toEqual(phrase);
  });

  it('converts colloquial words that have a learned correction too', async () => {
    const { store, transcriber } = setup();
    TestBed.inject(LearnedCorrections).learn('دیگه', 'همچنان');
    transcriber.load('دیگه', 'دیگه');
    store.update('دیگه', 0);
    await wait(20);
    expect(store.colloquialCount()).toBe(1);
    await transcriber.toWritten();
    expect(transcriber.text()).toBe('دیگر');
  });

  it('does nothing without colloquial words', async () => {
    const { transcriber } = setup();
    transcriber.editText('این متن نوشتاری است');
    expect(await transcriber.toWritten()).toBeNull();
  });
});
