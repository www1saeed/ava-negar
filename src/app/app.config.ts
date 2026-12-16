import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideAvaNegar } from './core/di/providers';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // TODO(#8): switch to 'auto' once the native plugin transcribes on Android.
    provideAvaNegar({ asr: 'mock' }),
  ],
};
