import { registerPlugin } from '@capacitor/core';
import type { OfflineAsrPlugin } from './definitions';

export const OfflineAsr = registerPlugin<OfflineAsrPlugin>('OfflineAsr', {
  web: () => import('./web').then((m) => new m.OfflineAsrWeb()),
});

export * from './definitions';
