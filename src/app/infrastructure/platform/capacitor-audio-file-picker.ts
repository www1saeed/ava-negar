import { Capacitor } from '@capacitor/core';
import type { OfflineAsrPlugin, PickAudioFileResult } from 'capacitor-offline-asr';
import { type AudioFilePicker, type PickedAudioFile, SpeechError } from '../../core/domain';
import { toSpeechError } from '../asr/speech-errors';
import { sharedAudio, shareFailed } from './web-shared-audio';

type Failed = (error: unknown) => void;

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
    return toFile(result);
  }

  onShared(listener: (file: PickedAudioFile) => void, failed = console.warn as Failed): void {
    const takeAll = async () => {
      let file: PickedAudioFile | null;
      while ((file = toFile(await this.plugin.takeSharedAudio()))) listener(file);
    };
    const take = () => void takeAll().catch((e) => failed(toSpeechError(e, 'PICK_FAILED')));
    if (!Capacitor.isNativePlatform()) {
      if (shareFailed()) failed(new SpeechError('PICK_FAILED', 'The shared audio was not kept'));
      void sharedAudio().then(
        (files) => files.forEach(listener),
        (e: unknown) => failed(toSpeechError(e, 'PICK_FAILED')),
      );
      return;
    }
    // Listening first: nothing shared in between is missed.
    void this.plugin.addListener('audioShared', take).then(take, (e: unknown) => console.warn(e));
  }
}

function toFile(result: PickAudioFileResult): PickedAudioFile | null {
  if (result.cancelled || !result.uri) return null;
  return {
    uri: result.uri,
    name: result.name ?? result.uri.split('/').pop() ?? 'audio',
    sizeBytes: result.sizeBytes,
  };
}
