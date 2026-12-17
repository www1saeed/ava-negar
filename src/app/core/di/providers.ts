import { Capacitor } from '@capacitor/core';
import {
  type EnvironmentProviders,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { OfflineAsr } from 'capacitor-offline-asr';
import { CapacitorSherpaOnnxAdapter } from '../../infrastructure/asr/capacitor-sherpa-onnx.adapter';
import { CapacitorSpeechModelManager } from '../../infrastructure/asr/capacitor-speech-model-manager';
import { MockSpeechModelManager } from '../../infrastructure/asr/mock-speech-model-manager';
import { MockSpeechToTextAdapter } from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { OpfsSpeechModelManager } from '../../infrastructure/asr/opfs-speech-model-manager';
import { CapacitorAudioFilePicker } from '../../infrastructure/platform/capacitor-audio-file-picker';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { capacitorPreferences } from '../../infrastructure/platform/key-value-store';
import {
  AUDIO_FILE_PICKER,
  SPEECH_MODEL_MANAGER,
  SPEECH_TO_TEXT_ENGINE,
  TEXT_NORMALIZER,
} from './tokens';

/**
 * - `mock`: simulated engine and simulated model storage (tests, UI work)
 * - `native`: capacitor-offline-asr plugin
 * - `auto`: native on Android/iOS; in the browser real model storage in OPFS (simulated
 *   storage where OPFS is missing) with the simulated engine until the WASM engine lands
 */
export type AsrEngineChoice = 'mock' | 'native' | 'auto';

export function provideAvaNegar(options: { asr: AsrEngineChoice }): EnvironmentProviders {
  const native =
    options.asr === 'native' || (options.asr === 'auto' && Capacitor.isNativePlatform());
  // One model manager per app; the engine always uses the model chosen in it.
  const models = native
    ? new CapacitorSpeechModelManager(OfflineAsr, capacitorPreferences)
    : options.asr === 'auto' && OpfsSpeechModelManager.isSupported()
      ? new OpfsSpeechModelManager({ prefs: capacitorPreferences })
      : new MockSpeechModelManager({ prefs: capacitorPreferences });
  return makeEnvironmentProviders([
    { provide: TEXT_NORMALIZER, useFactory: () => new NegarNormalizerAdapter() },
    // Same picker everywhere: the plugin's web fallback covers the browser.
    { provide: AUDIO_FILE_PICKER, useFactory: () => new CapacitorAudioFilePicker(OfflineAsr) },
    { provide: SPEECH_MODEL_MANAGER, useValue: models },
    // Restore the chosen model before the first screen asks whether it is installed.
    provideAppInitializer(() => models.restore()),
    {
      provide: SPEECH_TO_TEXT_ENGINE,
      useFactory: () =>
        models instanceof CapacitorSpeechModelManager
          ? new CapacitorSherpaOnnxAdapter(OfflineAsr, () => models.activeSpec())
          : new MockSpeechToTextAdapter({ models }),
    },
  ]);
}
