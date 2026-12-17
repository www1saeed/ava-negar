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
  updates: 'app.updates',
  learn: 'text.learn',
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
  /** Learn from the user's corrections (picked variants, retyped words). */
  readonly learn = signal(true);
  /** Look for a newer version when the app opens. */
  readonly updates = signal(true);
  /** A choice could not be stored (storage blocked or full): it applies until the app closes. */
  readonly saveFailed = signal(false);

  /** Settings changed since start: the stored value read later must not override them. */
  private readonly changed = new Set<keyof typeof KEYS>();

  readonly ready: Promise<void> = this.load();

  setNegar(on: boolean): void {
    this.negar.set(on);
    this.save('negar', on);
  }

  setSuggestions(on: boolean): void {
    this.suggestions.set(on);
    this.save('suggestions', on);
  }

  setLearn(on: boolean): void {
    this.learn.set(on);
    this.save('learn', on);
  }

  setUpdates(on: boolean): void {
    this.updates.set(on);
    this.save('updates', on);
  }

  private save(key: keyof typeof KEYS, on: boolean): void {
    this.changed.add(key);
    this.prefs.set(KEYS[key], String(on)).then(
      () => this.saveFailed.set(false),
      () => this.saveFailed.set(true),
    );
  }

  private async load(): Promise<void> {
    const stored = await Promise.all([
      this.prefs.get(KEYS.negar),
      this.prefs.get(KEYS.suggestions),
      this.prefs.get(KEYS.updates),
      this.prefs.get(KEYS.learn),
    ]).catch(() => null);
    if (!stored) return; // Storage not readable: the defaults stay.
    const [negar, suggestions, updates, learn] = stored;
    if (learn !== null && !this.changed.has('learn')) this.learn.set(learn === 'true');
    if (updates !== null && !this.changed.has('updates')) this.updates.set(updates === 'true');
    if (negar !== null && !this.changed.has('negar')) this.negar.set(negar === 'true');
    if (suggestions !== null && !this.changed.has('suggestions')) {
      this.suggestions.set(suggestions === 'true');
    }
  }
}
