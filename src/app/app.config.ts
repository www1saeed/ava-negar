import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideAvaNegar } from './core/di/providers';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Native sherpa-onnx engine on Android/iOS, simulated engine in the browser.
    provideAvaNegar({ asr: 'auto' }),
  ],
};
