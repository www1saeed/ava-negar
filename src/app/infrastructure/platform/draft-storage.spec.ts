import { browserDraftStorage, type DraftFiles, FileDraftStorage } from './draft-storage';

function fakeFiles() {
  const data = new Map<string, string>();
  const files: DraftFiles = {
    read: async (name) => {
      const value = data.get(name);
      if (value === undefined) throw new Error('missing');
      return value;
    },
    write: vi.fn(async (name: string, value: string) => void data.set(name, value)),
    delete: async (name) => void data.delete(name),
  };
  return { data, files };
}

describe('FileDraftStorage', () => {
  it('brings the last draft back after a restart, also after several saves', async () => {
    const { files } = fakeFiles();
    expect(await new FileDraftStorage(files).load()).toBeNull();
    for (const value of ['یک', 'دو', 'سه']) {
      const storage = new FileDraftStorage(files);
      await storage.save(value);
      expect(await new FileDraftStorage(files).load()).toBe(value);
    }
  });

  it('falls back to the draft before when the last write was cut off', async () => {
    const { data, files } = fakeFiles();
    const storage = new FileDraftStorage(files);
    await storage.save('قبلی');
    const before = new Set(data.keys());
    await storage.save('تازه');
    const last = [...data.keys()].find((name) => !before.has(name))!;
    data.set(last, data.get(last)!.slice(0, 8));
    const restarted = new FileDraftStorage(files);
    expect(await restarted.load()).toBe('قبلی');
    // The next save must not overwrite the only good file.
    await restarted.save('بعدی');
    expect([...data.values()].some((v) => v.includes('قبلی'))).toBe(true);
    expect(await new FileDraftStorage(files).load()).toBe('بعدی');
  });

  it('leaves nothing behind after a removal', async () => {
    const { data, files } = fakeFiles();
    const storage = new FileDraftStorage(files);
    await storage.save('یک');
    void storage.save('دو');
    await storage.remove();
    expect(data.size).toBe(0);
  });

  it('works on after a failed write', async () => {
    const { files } = fakeFiles();
    const storage = new FileDraftStorage(files);
    vi.mocked(files.write).mockRejectedValueOnce(new Error('full'));
    await expect(storage.save('یک')).rejects.toThrow('full');
    await storage.save('دو');
    expect(await storage.load()).toBe('دو');
  });
});

describe('browserDraftStorage', () => {
  it('stores at once, without waiting', () => {
    void browserDraftStorage.save('متن');
    expect(Object.values({ ...localStorage })).toContain('متن');
    void browserDraftStorage.remove();
    expect(localStorage.length + sessionStorage.length).toBe(0);
  });

  it('brings back what this tab showed, and in a new tab the last change', async () => {
    await browserDraftStorage.save('اینجا');
    localStorage.clear(); // Another tab cleared its editor.
    expect(await browserDraftStorage.load()).toBe('اینجا');
    await browserDraftStorage.save('تازه');
    sessionStorage.clear(); // A new tab.
    expect(await browserDraftStorage.load()).toBe('تازه');
    localStorage.clear();
    expect(await browserDraftStorage.load()).toBe('تازه');
  });
});
