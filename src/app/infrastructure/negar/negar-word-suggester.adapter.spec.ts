import { describe, expect, it, vi } from 'vitest';
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';

describe('NegarWordSuggesterAdapter', () => {
  it('suggests the dictionary word that sounds the same', async () => {
    const words = await new NegarWordSuggesterAdapter().suggest('این موزوع');
    expect(words[1]).toMatchObject({ text: 'موزوع', best: 'موضوع' });
  });

  it('offers the written form of colloquial words without replacing them', async () => {
    const [w] = await new NegarWordSuggesterAdapter().suggest('دیگه');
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

  it('uses the context model: a known word that hardly fits is marked, kept as written', async () => {
    const words = await new NegarWordSuggesterAdapter().suggest('رئیس دولت موت استعفا داد');
    expect(words[2]).toMatchObject({
      text: 'موت',
      best: 'موت',
      uncertain: true,
      reasons: ['context'],
    });
    expect(words[2].candidates).toContain('موقت');
  });

  it('suggests without the context model when it cannot be loaded', async () => {
    const load = () =>
      import('@1irani/negar/suggest').then((negar) => ({
        ...negar,
        loadContextModel: () => Promise.reject(new Error('offline')),
      }));
    const words = await new NegarWordSuggesterAdapter(load).suggest('این موزوع');
    expect(words[1]).toMatchObject({ text: 'موزوع', best: 'موضوع' });
  });
});
