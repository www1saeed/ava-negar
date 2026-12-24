import type { OfflineAsrPlugin } from 'capacitor-offline-asr';
import type { AudioFilePicker, PickedAudioFile } from '../../core/domain';
import { toSpeechError } from '../asr/speech-errors';

/**
 * Uses the plugin's picker: Android's document picker (`content://` URI) natively,
 * an `<input type="file">` (`blob:` URL) in the browser.
 */
export class CapacitorAudioFilePicker implements AudioFilePicker {
  constructor(private readonly plugin: OfflineAsrPlugin) {}

  async pickAudioFile(): Promise<PickedAudioFile | null> {
    const result = await this.plugin.pickAudioFile().catch((e: unknown) => {
      throw toSpeechError(e, 'PICK_FAILED');
    });
    if (result.cancelled || !result.uri) return null;
    return {
      uri: result.uri,
      name: result.name ?? result.uri.split('/').pop() ?? 'audio',
      sizeBytes: result.sizeBytes,
    };
  }
}
