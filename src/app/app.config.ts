import { Capacitor } from '@capacitor/core';
import {
  type ApplicationConfig,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideAvaNegar } from './core/di/providers';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Native sherpa-onnx engine on Android/iOS, simulated engine in the browser.
    provideAvaNegar({ asr: 'auto' }),
    // PWA offline cache, browser only: the Android/iOS app ships its files in the APK anyway.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && !Capacitor.isNativePlatform(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
