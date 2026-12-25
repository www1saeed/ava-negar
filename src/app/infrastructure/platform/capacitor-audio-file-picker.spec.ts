import { Capacitor } from '@capacitor/core';
import type { OfflineAsrPlugin, PickAudioFileResult } from 'capacitor-offline-asr';
import { CapacitorAudioFilePicker } from './capacitor-audio-file-picker';

function pickerReturning(result: PickAudioFileResult) {
  const plugin = { pickAudioFile: vi.fn(async () => result) } as unknown as OfflineAsrPlugin;
  return new CapacitorAudioFilePicker(plugin);
}

describe('CapacitorAudioFilePicker', () => {
  afterEach(() => vi.restoreAllMocks());

  it('maps a picked file', async () => {
    const picker = pickerReturning({
      cancelled: false,
      uri: 'content://com.android.providers.media.documents/document/audio%3A42',
      name: 'یادداشت.m4a',
      sizeBytes: 1234,
    });
    expect(await picker.pickAudioFile()).toEqual({
      uri: 'content://com.android.providers.media.documents/document/audio%3A42',
      name: 'یادداشت.m4a',
      sizeBytes: 1234,
    });
  });

  it('falls back to the last URI segment when the provider gives no name', async () => {
    const picker = pickerReturning({ cancelled: false, uri: 'content://x/y/rec.wav' });
    expect((await picker.pickAudioFile())?.name).toBe('rec.wav');
  });

  it('returns null when cancelled', async () => {
    expect(await pickerReturning({ cancelled: true }).pickAudioFile()).toBeNull();
  });

  it('hands over what was shared before and while the app is open', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const waiting = ['a', 'b'];
    let notify = () => undefined as void;
    const plugin = {
      takeSharedAudio: async () => {
        const name = waiting.shift();
        return name ? { cancelled: false, uri: `content://x/${name}`, name } : { cancelled: true };
      },
      addListener: async (_: string, listener: () => void) => {
        notify = listener;
        return { remove: async () => undefined };
      },
    } as unknown as OfflineAsrPlugin;
    const names: string[] = [];
    new CapacitorAudioFilePicker(plugin).onShared((file) => names.push(file.name));
    await vi.waitFor(() => expect(names).toEqual(['a', 'b']));
    waiting.push('c');
    notify();
    await vi.waitFor(() => expect(names).toEqual(['a', 'b', 'c']));
  });

  it('says when a shared file could not be taken', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const plugin = {
      addListener: vi.fn(async () => ({ remove: vi.fn() })),
      takeSharedAudio: vi.fn(async () => Promise.reject(new Error('full'))),
    } as unknown as OfflineAsrPlugin;
    const failed = vi.fn();
    new CapacitorAudioFilePicker(plugin).onShared(vi.fn(), failed);
    await vi.waitFor(() =>
      expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'PICK_FAILED' })),
    );
  });
});
