import { describe, expect, it, vi } from 'vitest';
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';

describe('NegarWordSuggesterAdapter', () => {
  it('suggests the dictionary word that sounds the same', async () => {
    const words = await new NegarWordSuggesterAdapter(undefined, { contextModel: false }).suggest(
      'این موزوع',
    );
    expect(words[1]).toMatchObject({ text: 'موزوع', best: 'موضوع' });
  });

  it('offers the written form of colloquial words without replacing them', async () => {
    const [w] = await new NegarWordSuggesterAdapter(undefined, { contextModel: false }).suggest(
      'دیگه',
    );
    expect(w).toMatchObject({ best: 'دیگه', reasons: ['colloquial'] });
    expect(w.candidates[0]).toBe('دیگر');
  });

  it('loads the word list once and not at all for empty text', async () => {
    const load = vi.fn(() => import('@1irani/negar/suggest'));
    const adapter = new NegarWordSuggesterAdapter(load);
    expect(await adapter.suggest('  ')).toEqual([]);
    expect(load).not.toHaveBeenCalled();
    await adapter.suggest('کتاب');
    await adapter.suggest('سد');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed load', async () => {
    const load = vi
      .fn<() => Promise<typeof import('@1irani/negar/suggest')>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(() => import('@1irani/negar/suggest'));
    const adapter = new NegarWordSuggesterAdapter(load);
    await expect(adapter.suggest('کتاب')).rejects.toThrow('offline');
    expect((await adapter.suggest('کتاب'))[0].text).toBe('کتاب');
  });

  // The real context model is not loaded here: Negar keeps it for the whole module, and the other
  // tests share that module. Negar's own tests cover what it does.
  it('loads the context model in the background and reports when it improved', async () => {
    let loaded = false;
    const load = () =>
      import('@1irani/negar/suggest').then((negar) => ({
        ...negar,
        contextModelLoaded: () => loaded,
        loadContextModel: async () => void (loaded = true),
      }));
    const adapter = new NegarWordSuggesterAdapter(load);
    const improved = vi.fn();
    adapter.onImproved(improved);
    await adapter.suggest('کتاب');
    expect(await adapter.contextModelReady()).toBe(true);
    expect(improved).toHaveBeenCalledTimes(1);
  });

  it('suggests without the context model while it cannot be loaded, and tries again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const attempt = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(undefined);
    const load = () =>
      import('@1irani/negar/suggest').then((negar) => ({
        ...negar,
        contextModelLoaded: () => false,
        loadContextModel: attempt,
      }));
    const adapter = new NegarWordSuggesterAdapter(load);
    const words = await adapter.suggest('این موزوع');
    expect(words[1]).toMatchObject({ text: 'موزوع', best: 'موضوع' });
    expect(await adapter.contextModelReady()).toBe(false);
    await adapter.suggest('کتاب');
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it('leaves the context model out on request', async () => {
    const attempt = vi.fn(() => Promise.resolve());
    const load = () =>
      import('@1irani/negar/suggest').then((negar) => ({
        ...negar,
        contextModelLoaded: () => false,
        loadContextModel: attempt,
      }));
    await new NegarWordSuggesterAdapter(load, { contextModel: false }).suggest('کتاب');
    expect(attempt).not.toHaveBeenCalled();
  });
});
