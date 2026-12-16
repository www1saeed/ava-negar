import type { OfflineAsrPlugin, PickAudioFileResult } from 'capacitor-offline-asr';
import { CapacitorAudioFilePicker } from './capacitor-audio-file-picker';

function pickerReturning(result: PickAudioFileResult) {
  const plugin = { pickAudioFile: vi.fn(async () => result) } as unknown as OfflineAsrPlugin;
  return new CapacitorAudioFilePicker(plugin);
}

describe('CapacitorAudioFilePicker', () => {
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
});
