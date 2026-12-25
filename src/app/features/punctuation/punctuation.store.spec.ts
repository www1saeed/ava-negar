import { TestBed } from '@angular/core/testing';
import { PUNCTUATOR } from '../../core/di/tokens';
import { DownloadCancelledError, type Punctuator } from '../../core/domain';
import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { PunctuationStore } from './punctuation.store';

function setup(changes: Partial<Punctuator> = {}) {
  let installed = false;
  const punctuator: Punctuator = {
    supported: true,
    sizeBytes: 60e6,
    installed: async () => installed,
    download: vi.fn(async (progress) => {
      progress?.(41.7);
      installed = true;
    }),
    remove: async () => void (installed = false),
    stop: vi.fn(),
    punctuate: async (text) => `${text}.`,
    ...changes,
  };
  const prefs = { get: async () => null, set: async () => undefined };
  TestBed.configureTestingModule({
    providers: [
      { provide: PUNCTUATOR, useValue: punctuator },
      { provide: APP_PREFS, useValue: prefs },
    ],
  });
  return {
    punctuator,
    store: TestBed.inject(PunctuationStore),
    settings: TestBed.inject(AppSettings),
  };
}

describe('PunctuationStore', () => {
  it('downloads once, marks text while it is on, and deletes the model', async () => {
    const { store, settings, punctuator } = setup();
    expect(await store.punctuate('خوب')).toBe('خوب');
    await store.setEnabled(true);
    expect([settings.punctuation(), store.installed(), store.progress()]).toEqual([
      true,
      true,
      null,
    ]);
    expect(await store.punctuate('خوب')).toBe('خوب.');
    await store.setEnabled(false);
    await store.setEnabled(true);
    expect(punctuator.download).toHaveBeenCalledTimes(1);
    await store.remove();
    expect([settings.punctuation(), store.installed()]).toEqual([false, false]);
  });

  it('stays off after a failed download, and says so; a cancel says nothing', async () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    const { store, settings } = setup({
      download: (_, signal) =>
        new Promise((_resolve, reject) => {
          signal!.addEventListener('abort', () => reject(new DownloadCancelledError()));
          if (failNow) reject(new Error('offline'));
        }),
    });
    let failNow = true;
    await store.setEnabled(true);
    expect([settings.punctuation(), store.problem()]).toEqual([false, 'download']);
    failNow = false;
    const done = store.setEnabled(true);
    await vi.waitFor(() => expect(store.progress()).toBe(0));
    await store.setEnabled(false);
    await done;
    expect([settings.punctuation(), store.problem(), store.progress()]).toEqual([
      false,
      null,
      null,
    ]);
  });

  it('starts again when turned on while the last download is being cancelled', async () => {
    let round = 0;
    const { store, settings } = setup({
      download: (_, signal) =>
        round++
          ? Promise.resolve()
          : new Promise((_resolve, reject) => {
              const cancel = () => setTimeout(() => reject(new DownloadCancelledError()), 5);
              signal!.addEventListener('abort', cancel);
            }),
    });
    const first = store.setEnabled(true);
    await vi.waitFor(() => expect(store.progress()).toBe(0));
    void store.setEnabled(false);
    await store.setEnabled(true);
    await first;
    expect([settings.punctuation(), round]).toEqual([true, 2]);
  });

  it('turns itself off where the model is gone, and tells a model that does not run', async () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    let there = false;
    const { store, settings } = setup({
      installed: async () => there,
      download: async () => {
        there = true;
        throw new Error('no memory');
      },
    });
    settings.setPunctuation(true);
    await store.refresh();
    expect([settings.punctuation(), store.problem()]).toEqual([false, 'missing']);
    await store.setEnabled(true);
    expect([settings.punctuation(), store.problem()]).toEqual([false, 'unusable']);
  });

  it('keeps the text where the model fails', async () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    const { store, settings } = setup({ punctuate: () => Promise.reject(new Error('x')) });
    settings.setPunctuation(true);
    expect(await store.punctuate('خوب')).toBe('خوب');
  });
});
