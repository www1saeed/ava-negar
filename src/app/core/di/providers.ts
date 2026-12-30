import { Capacitor } from '@capacitor/core';
import {
  type EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
} from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { OfflineAsr } from 'capacitor-offline-asr';
import { CapacitorSherpaOnnxAdapter } from '../../infrastructure/asr/capacitor-sherpa-onnx.adapter';
import { CapacitorSpeechModelManager } from '../../infrastructure/asr/capacitor-speech-model-manager';
import { MockSpeechModelManager } from '../../infrastructure/asr/mock-speech-model-manager';
import { MockSpeechToTextAdapter } from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { OpfsSpeechModelManager } from '../../infrastructure/asr/opfs-speech-model-manager';
import { WasmSherpaOnnxAdapter } from '../../infrastructure/asr/wasm-sherpa-onnx.adapter';
import { CapacitorAudioFilePicker } from '../../infrastructure/platform/capacitor-audio-file-picker';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { WorkerWordSuggesterAdapter } from '../../infrastructure/negar/worker-word-suggester.adapter';
import { capacitorPreferences } from '../../infrastructure/platform/key-value-store';
import { OnnxPunctuator } from '../../infrastructure/punctuation/onnx-punctuator';
import { GithubReleaseChecker } from '../../infrastructure/update/github-release-checker';
import { PwaUpdateChecker } from '../../infrastructure/update/pwa-update-checker';
import { IS_PLAY_BUILD } from '../distribution';
import { APP_VERSION } from '../version';
import {
  AUDIO_FILE_PICKER,
  PUNCTUATOR,
  SPEECH_MODEL_MANAGER,
  SPEECH_TO_TEXT_ENGINE,
  TEXT_NORMALIZER,
  UPDATE_CHECKER,
  WORD_SUGGESTER,
} from './tokens';

/**
 * - `mock`: simulated engine and simulated model storage (tests, UI work)
 * - `native`: capacitor-offline-asr plugin
 * - `auto`: native on Android/iOS; in the browser sherpa-onnx as WebAssembly with the models
 *   in OPFS (the simulated engine and storage where the browser lacks OPFS or workers)
 */
export type AsrEngineChoice = 'mock' | 'native' | 'auto';

export function provideAvaNegar(options: { asr: AsrEngineChoice }): EnvironmentProviders {
  const native =
    options.asr === 'native' || (options.asr === 'auto' && Capacitor.isNativePlatform());
  // One model manager per app; the engine always uses the model chosen in it.
  const models = native
    ? new CapacitorSpeechModelManager(OfflineAsr, capacitorPreferences)
    : options.asr === 'auto' && browserEngineSupported()
      ? new OpfsSpeechModelManager({ prefs: capacitorPreferences })
      : new MockSpeechModelManager({ prefs: capacitorPreferences });
  return makeEnvironmentProviders([
    { provide: TEXT_NORMALIZER, useFactory: () => new NegarNormalizerAdapter() },
    { provide: PUNCTUATOR, useFactory: () => new OnnxPunctuator({ prefs: capacitorPreferences }) },
    // In a web worker where there are workers (not in unit tests): the editor stays responsive.
    {
      provide: WORD_SUGGESTER,
      useFactory: () =>
        typeof Worker === 'undefined'
          ? // Without workers Negar runs on the main thread: the context model would block it.
            new NegarWordSuggesterAdapter(undefined, { contextModel: false })
          : new WorkerWordSuggesterAdapter(),
    },
    // Same picker everywhere: the plugin's web fallback covers the browser.
    { provide: AUDIO_FILE_PICKER, useFactory: () => new CapacitorAudioFilePicker(OfflineAsr) },
    { provide: SPEECH_MODEL_MANAGER, useValue: models },
    // Android asks GitHub for the latest release; the web app asks its own service worker. The
    // constant, not the token, so that the GitHub check is not even in the bundle for Google Play.
    {
      provide: UPDATE_CHECKER,
      useFactory: () =>
        IS_PLAY_BUILD
          ? { check: async () => null }
          : native
            ? new GithubReleaseChecker({ current: APP_VERSION, prefs: capacitorPreferences })
            : new PwaUpdateChecker(inject(SwUpdate, { optional: true })),
    },
    // Restore the chosen model before the first screen asks whether it is installed.
    provideAppInitializer(() => models.restore()),
    {
      provide: SPEECH_TO_TEXT_ENGINE,
      useFactory: () =>
        models instanceof CapacitorSpeechModelManager
          ? new CapacitorSherpaOnnxAdapter(OfflineAsr, () => models.activeSpec(), 2, models)
          : models instanceof OpfsSpeechModelManager
            ? new WasmSherpaOnnxAdapter(models)
            : new MockSpeechToTextAdapter({ models }),
    },
  ]);
}

/** OPFS for the models, a worker and WebAssembly for the engine. */
function browserEngineSupported(): boolean {
  return (
    OpfsSpeechModelManager.isSupported() &&
    typeof Worker === 'function' &&
    typeof WebAssembly === 'object'
  );
}
