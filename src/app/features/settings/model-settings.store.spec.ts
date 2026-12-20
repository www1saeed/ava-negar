import { TestBed } from '@angular/core/testing';
import { SPEECH_MODEL_MANAGER } from '../../core/di/tokens';
import { ASR_MODEL_CATALOG } from '../../infrastructure/asr/asr-models';
import { MockSpeechModelManager } from '../../infrastructure/asr/mock-speech-model-manager';
import { MockSpeechToTextAdapter } from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { LEARNED_PREFS, LearnedCorrections } from '../learning/learned-corrections';
import { ModelSettingsStore } from './model-settings.store';

const [DEFAULT_ID, KOOCHIK, RIZEH] = ASR_MODEL_CATALOG.map((e) => e.model.id);

function setup(options: ConstructorParameters<typeof MockSpeechModelManager>[0] = {}) {
  const manager = new MockSpeechModelManager({ delayMs: 0, ...options });
  TestBed.configureTestingModule({
    providers: [
      ModelSettingsStore,
      { provide: SPEECH_MODEL_MANAGER, useValue: manager },
      { provide: LEARNED_PREFS, useValue: memoryStore() },
    ],
  });
  return {
    manager,
    store: TestBed.inject(ModelSettingsStore),
    learned: TestBed.inject(LearnedCorrections),
  };
}

describe('ModelSettingsStore', () => {
  it('lists the catalog with the default model active', async () => {
    const { store } = setup({ installed: [RIZEH] });
    await store.refresh();
    const rows = store.rows();
    expect(rows.map((r) => r.model.id)).toEqual(ASR_MODEL_CATALOG.map((e) => e.model.id));
    expect(rows[0].active).toBe(true);
    expect(rows.find((r) => r.model.id === RIZEH)?.state?.installed).toBe(true);
    expect(rows[0].state?.installed).toBe(false);
  });

  it('downloads a model with progress and marks it installed', async () => {
    const { store } = setup();
    const seen: number[] = [];
    const download = store.download(KOOCHIK);
    seen.push(store.job()?.percent ?? -1);
    await download;
    expect(seen[0]).toBeGreaterThanOrEqual(0);
    expect(store.job()).toBeNull();
    expect(store.rows()[1].state?.installed).toBe(true);
  });

  it('cancels a download without an error, and a new download works', async () => {
    const { store } = setup({ delayMs: 4 });
    const download = store.download(KOOCHIK);
    store.cancel();
    expect(store.job()?.cancelling).toBe(true);
    store.cancel(); // a second tap changes nothing
    await download;
    expect(store.job()).toBeNull();
    expect(store.error()).toBeNull();
    expect(store.rows()[1].state?.installed).toBe(false);
    await store.download(KOOCHIK);
    expect(store.rows()[1].state?.installed).toBe(true);
  });

  it('imports from a folder, and a cancelled picker changes nothing', async () => {
    const { manager, store } = setup({ importOutcome: 'cancel' });
    await store.importFromFolder(KOOCHIK);
    expect(manager.isInstalled(KOOCHIK)).toBe(false);
    expect(store.error()).toBeNull();

    manager.importOutcome = 'ok';
    await store.importFromFolder(KOOCHIK);
    expect(manager.isInstalled(KOOCHIK)).toBe(true);
  });

  it('reports the error code when the folder lacks model files', async () => {
    const { store } = setup({ importOutcome: 'missing-files' });
    await store.importFromFolder(KOOCHIK);
    // The panel turns the code into a text of the interface language (I18n.errorText).
    expect(store.error()).toContain('MISSING_FILES');
    expect(store.job()).toBeNull();
  });

  it('deletes only after a second tap', async () => {
    const { manager, store } = setup({ installed: [KOOCHIK] });
    await store.remove(KOOCHIK);
    expect(store.confirmDelete()).toBe(KOOCHIK);
    expect(manager.isInstalled(KOOCHIK)).toBe(true);
    await store.remove(KOOCHIK);
    expect(manager.isInstalled(KOOCHIK)).toBe(false);
    expect(store.confirmDelete()).toBeNull();
  });

  it('persists the active model and the engine follows it', async () => {
    const prefs = memoryStore();
    const { manager, store } = setup({ installed: [RIZEH], prefs });
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, models: manager });
    expect(await engine.isModelDownloaded()).toBe(false);

    await store.select(RIZEH);
    expect(store.activeId()).toBe(RIZEH);
    expect(await engine.isModelDownloaded()).toBe(true);

    const restored = new MockSpeechModelManager({ prefs });
    await restored.restore();
    expect(restored.activeModelId()).toBe(RIZEH);
  });

  it('shows the last selection when an earlier one finishes later', async () => {
    const { manager, store } = setup({ installed: [RIZEH] });
    const choose = manager.setActiveModel.bind(manager);
    let open = () => undefined as void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    vi.spyOn(manager, 'setActiveModel').mockImplementationOnce(async (id) => {
      const done = choose(id);
      await gate; // e.g. still looking for a stand-in
      return done;
    });
    const first = store.select(DEFAULT_ID);
    await store.select(RIZEH);
    open();
    await first;
    expect(manager.activeModelId()).toBe(RIZEH);
    expect(store.activeId()).toBe(RIZEH);
  });

  it('ignores a persisted id that is no longer offered', async () => {
    const restored = new MockSpeechModelManager({
      prefs: memoryStore({ 'asr.activeModel': 'removed-model' }),
    });
    await restored.restore();
    expect(restored.activeModelId()).toBe(DEFAULT_ID);
  });

  it('keeps an installed model when no choice was saved', async () => {
    const prefs = memoryStore();
    const restored = new MockSpeechModelManager({ installed: [KOOCHIK], prefs });
    await restored.restore();
    expect(restored.activeModelId()).toBe(KOOCHIK);

    // The kept model is saved: a later download of the default does not switch to it.
    const later = new MockSpeechModelManager({ installed: [KOOCHIK, DEFAULT_ID], prefs });
    await later.restore();
    expect(later.activeModelId()).toBe(KOOCHIK);
  });

  it('prefers the default when it is installed and no choice was saved', async () => {
    const restored = new MockSpeechModelManager({ installed: [KOOCHIK, DEFAULT_ID] });
    await restored.restore();
    expect(restored.activeModelId()).toBe(DEFAULT_ID);
  });

  it('runs one job at a time', async () => {
    const { manager, store } = setup();
    const first = store.download(KOOCHIK);
    await store.download(RIZEH); // ignored while the first one runs
    await first;
    expect(manager.isInstalled(KOOCHIK)).toBe(true);
    expect(manager.isInstalled(RIZEH)).toBe(false);
  });
});

describe('ModelSettingsStore learned hotwords', () => {
  it('favours learned words only when switched on, after the own list', async () => {
    const prefs = memoryStore();
    const { manager, store, learned } = setup({ prefs });
    await learned.ready;
    await store.saveHotwords('طواف');
    learned.learn('تواف', 'طواف'); // already on the own list
    learned.learn('قربت', 'غربت');
    learned.learn('سهرا', 'سهره', { prev: 'پرنده' }); // one context only: not everywhere
    TestBed.tick();
    expect(store.learnedCount()).toBe(2);

    expect(store.useLearned()).toBe(false); // off by default: it is slower
    expect(manager.activeSpec().hotwords).toEqual(['طواف']);

    await store.setUseLearned(true);
    expect(store.revision()).toBe(2);
    expect(manager.activeSpec().hotwords).toEqual(['طواف', 'غربت']);

    learned.clear();
    TestBed.tick();
    expect(manager.activeSpec().hotwords).toEqual(['طواف']);

    const restored = new MockSpeechModelManager({ prefs });
    await restored.restore();
    expect(restored.useLearnedHotwords()).toBe(true);
  });

  it('hands the stored learned words to the manager before the first model load', async () => {
    const { manager, store, learned } = setup();
    await learned.ready;
    learned.learn('قربت', 'غربت');
    await manager.setUseLearnedHotwords(true);
    manager.setLearnedHotwords([]); // as on a fresh start, before the effect ran
    await store.ready();
    expect(manager.activeSpec().hotwords).toEqual(['غربت']);
  });

  it('learned words alone switch on hotwords', async () => {
    const { manager, store, learned } = setup();
    await learned.ready;
    await store.setUseLearned(true);
    expect(manager.activeSpec().hotwords).toBeUndefined();
    learned.learn('قربت', 'غربت');
    TestBed.tick();
    expect(manager.activeSpec().hotwords).toEqual(['غربت']);
  });
});

describe('ModelSettingsStore hotwords', () => {
  it('saves normalized terms that the transducer gets and the CTC model does not', async () => {
    const prefs = memoryStore();
    const { manager, store } = setup({ prefs });
    expect(store.hotwordsOffered).toBe(true);
    expect(store.hotwordsSupported()).toBe(true);

    await store.saveHotwords('طواف\nذی‌حجه\nطواف\n');
    expect(store.hotwords()).toBe('طواف\nذی حجه');
    expect(store.hotwordsSaved()).toBe(2);
    expect(store.revision()).toBe(1);
    expect(manager.activeSpec()).toMatchObject({ hotwords: ['طواف', 'ذی حجه'], hotwordsScore: 4 });

    await store.select(KOOCHIK);
    expect(store.hotwordsSupported()).toBe(false);
    expect(manager.activeSpec().hotwords).toBeUndefined();

    const restored = new MockSpeechModelManager({ prefs });
    await restored.restore();
    expect(restored.hotwords()).toEqual(['طواف', 'ذی حجه']);
  });

  it('an empty list restores plain greedy decoding', async () => {
    const { manager, store } = setup();
    await store.saveHotwords('غربت');
    await store.saveHotwords('  \n');
    expect(store.hotwordsSaved()).toBe(0);
    expect(manager.activeSpec().hotwords).toBeUndefined();
  });
});

describe('ModelSettingsStore revision', () => {
  it('counts every finished change, also failed jobs', async () => {
    const { manager, store } = setup({ importOutcome: 'missing-files' });
    expect(store.revision()).toBe(0);
    await store.select(RIZEH);
    await store.download(RIZEH);
    await store.importFromFolder(KOOCHIK);
    manager.importOutcome = 'ok';
    await store.remove(RIZEH); // asks only
    await store.remove(RIZEH);
    expect(store.revision()).toBe(4);
  });
});
