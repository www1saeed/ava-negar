import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import {
  capacitorPreferences,
  type KeyValueStore,
} from '../../infrastructure/platform/key-value-store';

export const APP_PREFS = new InjectionToken<KeyValueStore>('APP_PREFS', {
  providedIn: 'root',
  factory: () => capacitorPreferences,
});

const KEYS = {
  negar: 'text.negar',
  suggestions: 'text.suggestions',
} as const;

/**
 * How the app treats the text, remembered on the device. The other settings live where they are
 * used (keyboard, language, speech model) and the settings dialog shows them all in one place.
 */
@Injectable({ providedIn: 'root' })
export class AppSettings {
  private readonly prefs = inject(APP_PREFS);

  /** Clean up new text with Negar. */
  readonly negar = signal(true);
  /** Word suggestions (needs Negar): likely spellings for new text, marks and variants. */
  readonly suggestions = signal(true);

  readonly ready: Promise<void> = this.load();

  setNegar(on: boolean): void {
    this.negar.set(on);
    void this.prefs.set(KEYS.negar, String(on));
  }

  setSuggestions(on: boolean): void {
    this.suggestions.set(on);
    void this.prefs.set(KEYS.suggestions, String(on));
  }

  private async load(): Promise<void> {
    const [negar, suggestions] = await Promise.all([
      this.prefs.get(KEYS.negar),
      this.prefs.get(KEYS.suggestions),
    ]);
    if (negar !== null) this.negar.set(negar === 'true');
    if (suggestions !== null) this.suggestions.set(suggestions === 'true');
  }
}
