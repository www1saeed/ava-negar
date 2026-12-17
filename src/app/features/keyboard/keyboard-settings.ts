import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  capacitorPreferences,
  type KeyValueStore,
} from '../../infrastructure/platform/key-value-store';

export const KEYBOARD_PREFS = new InjectionToken<KeyValueStore>('KEYBOARD_PREFS', {
  providedIn: 'root',
  factory: () => capacitorPreferences,
});

/**
 * Touch devices (phones, tablets, the Android app) have a system keyboard that handles Persian:
 * they get the slim character bar. Everything else gets the full on-screen keyboard.
 */
export function prefersCharacterBar(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

const KEYS = {
  keyboard: 'keyboard.visible',
  physical: 'keyboard.physicalPersian',
  bar: 'keyboard.characterBar',
} as const;

/** Which input helpers are switched on; remembered across visits. */
@Injectable({ providedIn: 'root' })
export class KeyboardSettings {
  private readonly prefs = inject(KEYBOARD_PREFS);

  readonly mode = signal<'keyboard' | 'bar'>(prefersCharacterBar() ? 'bar' : 'keyboard');
  /** The full on-screen keyboard is shown (desktop). */
  readonly keyboardVisible = signal(false);
  /** The physical keyboard types Persian (desktop). */
  readonly physicalPersian = signal(false);
  /** The character bar appears above the system keyboard (touch). */
  readonly characterBar = signal(true);

  readonly ready: Promise<void> = this.load();

  setKeyboardVisible(on: boolean) {
    this.keyboardVisible.set(on);
    void this.prefs.set(KEYS.keyboard, String(on));
  }

  setPhysicalPersian(on: boolean) {
    this.physicalPersian.set(on);
    void this.prefs.set(KEYS.physical, String(on));
  }

  setCharacterBar(on: boolean) {
    this.characterBar.set(on);
    void this.prefs.set(KEYS.bar, String(on));
  }

  private async load() {
    const [keyboard, physical, bar] = await Promise.all([
      this.prefs.get(KEYS.keyboard),
      this.prefs.get(KEYS.physical),
      this.prefs.get(KEYS.bar),
    ]);
    if (keyboard !== null) this.keyboardVisible.set(keyboard === 'true');
    if (physical !== null) this.physicalPersian.set(physical === 'true');
    if (bar !== null) this.characterBar.set(bar === 'true');
  }
}
