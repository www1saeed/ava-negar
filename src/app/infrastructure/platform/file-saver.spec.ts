import { Capacitor } from '@capacitor/core';
import { FileSaver, toBase64 } from './file-saver';

describe('toBase64', () => {
  it('encodes long data in pieces without a seam', () => {
    const data = Uint8Array.from({ length: 100_001 }, (_, i) => i % 256);
    const back = Uint8Array.from(atob(toBase64(data)), (c) => c.charCodeAt(0));
    expect(back).toEqual(data);
  });
});

describe('FileSaver', () => {
  afterEach(() => vi.restoreAllMocks());
  const data = new Uint8Array([1, 2, 3]);

  function android(share: () => Promise<{ activityType: string }>) {
    const calls: string[] = [];
    const log = <T>(name: string, result: () => Promise<T>) => {
      calls.push(name);
      return result();
    };
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const saver = new FileSaver();
    saver.files = async () => ({
      rmdir: () => log('delete', () => Promise.reject(new Error('Folder does not exist'))),
      writeFile: () => log('write', async () => ({ uri: 'file:///cache/export/a.txt' })),
    });
    const shared = vi.fn(() => log('share', share));
    saver.shareSheet = { share: shared };
    return { calls, shared, saver };
  }

  it('deletes the last file, writes the new one and shares it on Android', async () => {
    const { calls, shared, saver } = android(async () => ({ activityType: '' }));
    await saver.save('a.txt', data, 'text/plain');
    expect(calls).toEqual(['delete', 'write', 'share']);
    expect(shared).toHaveBeenCalledWith({ files: ['file:///cache/export/a.txt'] });
  });

  it('takes a closed share sheet as done, but not a failure', async () => {
    const closed = android(() => Promise.reject(new Error('Share canceled')));
    await expect(closed.saver.save('a.txt', data, 'text/plain')).resolves.toBeUndefined();
    const failed = android(() => Promise.reject(new Error('Failed to find configured root')));
    await expect(failed.saver.save('a.txt', data, 'text/plain')).rejects.toThrow('root');
  });

  it('downloads in the browser', async () => {
    URL.createObjectURL ??= () => '';
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    let name = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    await new FileSaver().save('a.txt', data, 'text/plain');
    expect(name).toBe('a.txt');
  });
});
