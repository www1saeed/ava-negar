import type { KeyValueStore } from '../../../src/app/infrastructure/platform/key-value-store';
import type { ExtensionApi } from './api';

/** KeyValueStore over the add-on's own storage (shared by all its pages). */
export function extensionStore(api: ExtensionApi): KeyValueStore {
  return {
    async get(key) {
      const value = (await api.storage.local.get(key))[key];
      return typeof value === 'string' ? value : null;
    },
    async set(key, value) {
      await api.storage.local.set({ [key]: value });
    },
  };
}

export interface AddonSettings {
  /** Clean up the text with Negar. */
  readonly negar: boolean;
  /** Add ، . ؟ (needs a model of its own). */
  readonly punctuation: boolean;
  /** Show the microphone button at focused text fields. */
  readonly fieldButton: boolean;
}

export const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS: AddonSettings = {
  negar: true,
  punctuation: false,
  fieldButton: true,
};

export async function loadSettings(api: ExtensionApi): Promise<AddonSettings> {
  const stored = (await api.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY];
  return { ...DEFAULT_SETTINGS, ...(stored && typeof stored === 'object' ? stored : {}) };
}

export async function saveSettings(api: ExtensionApi, settings: AddonSettings): Promise<void> {
  await api.storage.local.set({ [SETTINGS_KEY]: settings });
}
