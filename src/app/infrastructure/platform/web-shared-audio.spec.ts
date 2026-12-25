import { sharedAudio, shareFailed } from './web-shared-audio';

describe('shared audio in the web app', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    history.replaceState(null, '', '/');
  });

  it('offers what waits until it is released, and drops what cannot be read', async () => {
    const entry = (name: string, blob: () => Promise<Blob>) => ({
      headers: new Headers({ 'X-File-Name': encodeURIComponent(name) }),
      blob,
    });
    const entries = new Map([
      ['1', entry('x.ogg', async () => Promise.reject(new Error('damaged')))],
      ['2', entry('پیام.ogg', async () => new Blob(['OggS']))],
    ]);
    const cache = {
      keys: async () => [...entries.keys()],
      match: async (key: string) => entries.get(key),
      delete: async (key: string) => entries.delete(key),
    };
    vi.stubGlobal('caches', { has: async () => true, open: async () => cache });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:2');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    vi.spyOn(console, 'warn').mockReturnValue();

    const files = await sharedAudio();
    expect(files).toMatchObject([{ uri: 'blob:2', name: 'پیام.ogg', sizeBytes: 4 }]);
    expect([...entries.keys()]).toEqual(['2']);
    files[0].release!();
    expect(entries.size).toBe(0);
    expect(revoke).toHaveBeenCalledWith('blob:2');
  });

  it('has nothing where there is no cache', async () => {
    vi.stubGlobal('caches', undefined);
    expect(await sharedAudio()).toEqual([]);
  });

  it('tells once that a share failed', () => {
    history.replaceState(null, '', '/?shared=failed');
    expect(shareFailed()).toBe(true);
    expect(location.search).toBe('');
    expect(shareFailed()).toBe(false);
    history.replaceState(null, '', '/?shared');
    expect(shareFailed()).toBe(false);
  });
});
