import { Capacitor } from '@capacitor/core';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { OfflineAsr } from 'capacitor-offline-asr';
import { CapacitorSherpaOnnxAdapter } from '../../infrastructure/asr/capacitor-sherpa-onnx.adapter';
import { MockSpeechToTextAdapter } from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { CapacitorAudioFilePicker } from '../../infrastructure/platform/capacitor-audio-file-picker';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { AUDIO_FILE_PICKER, SPEECH_TO_TEXT_ENGINE, TEXT_NORMALIZER } from './tokens';

/**
 * - `mock`: simulated engine (browser, tests, UI work)
 * - `native`: capacitor-offline-asr plugin
 * - `auto`: native on Android/iOS, mock elsewhere
 */
export type AsrEngineChoice = 'mock' | 'native' | 'auto';

export function provideAvaNegar(options: { asr: AsrEngineChoice }): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: TEXT_NORMALIZER, useFactory: () => new NegarNormalizerAdapter() },
    // Same picker everywhere: the plugin's web fallback covers the browser.
    { provide: AUDIO_FILE_PICKER, useFactory: () => new CapacitorAudioFilePicker(OfflineAsr) },
    {
      provide: SPEECH_TO_TEXT_ENGINE,
      useFactory: () => {
        const native =
          options.asr === 'native' || (options.asr === 'auto' && Capacitor.isNativePlatform());
        return native ? new CapacitorSherpaOnnxAdapter(OfflineAsr) : new MockSpeechToTextAdapter();
      },
    },
  ]);
}
