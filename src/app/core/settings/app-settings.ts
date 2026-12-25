import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import type { ColloquialMode, MarkingLevel } from '../domain';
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
  paragraphs: 'text.paragraphs',
  punctuation: 'text.punctuation',
  numbers: 'text.numbers',
  listen: 'text.listen',
  suggestions: 'text.suggestions',
  updates: 'app.updates',
  learn: 'text.learn',
  colloquial: 'text.colloquial',
  marking: 'text.marking',
  theme: 'app.theme',
  textSize: 'app.textSize',
} as const;

export type Theme = 'system' | 'light' | 'dark';
export type TextSize = 'normal' | 'large' | 'larger';

/**
 * How the app treats the text, remembered on the device. The other settings live where they are
 * used (keyboard, language, speech model) and the settings dialog shows them all in one place.
 */
@Injectable({ providedIn: 'root' })
export class AppSettings {
  private readonly prefs = inject(APP_PREFS);

  /** Clean up new text with Negar. */
  readonly negar = signal(true);
  /** Start a new paragraph where the speaker paused for long. */
  readonly paragraphs = signal(true);
  /** Put ، . ؟ into new text (needs a model of its own, see PunctuationStore). */
  readonly punctuation = signal(false);
  /** Numbers in words become digits in new text (needs the suggestions, which mark them). */
  readonly numbers = signal(false);
  /** Keep the audio while its text is in the editor, to listen to single words. */
  readonly listen = signal(false);
  /** Word suggestions (needs Negar): likely spellings for new text, marks and variants. */
  readonly suggestions = signal(true);
  /** Learn from the user's corrections (picked variants, retyped words). */
  readonly learn = signal(true);
  /** Colloquial words in new text: kept, written form offered (default) or used. */
  readonly colloquial = signal<ColloquialMode>('offer');
  /** Which words are marked: only those in doubt, or also every word not in the dictionary. */
  readonly marking = signal<MarkingLevel>('unknown');
  /** Light or dark, or as the device is set. */
  readonly theme = signal<Theme>('system');
  /** Size of the text in the editor. */
  readonly textSize = signal<TextSize>('normal');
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

  setParagraphs(on: boolean): void {
    this.paragraphs.set(on);
    this.save('paragraphs', on);
  }

  setPunctuation(on: boolean): void {
    this.punctuation.set(on);
    this.save('punctuation', on);
  }

  setNumbers(on: boolean): void {
    this.numbers.set(on);
    this.save('numbers', on);
  }

  setListen(on: boolean): void {
    this.listen.set(on);
    this.save('listen', on);
  }

  setSuggestions(on: boolean): void {
    this.suggestions.set(on);
    this.save('suggestions', on);
  }

  setLearn(on: boolean): void {
    this.learn.set(on);
    this.save('learn', on);
  }

  setColloquial(mode: ColloquialMode): void {
    this.colloquial.set(mode);
    this.save('colloquial', mode);
  }

  setMarking(level: MarkingLevel): void {
    this.marking.set(level);
    this.save('marking', level);
  }

  setUpdates(on: boolean): void {
    this.updates.set(on);
    this.save('updates', on);
  }

  setTheme(theme: Theme): void {
    this.theme.set(theme);
    this.save('theme', theme);
  }

  setTextSize(size: TextSize): void {
    this.textSize.set(size);
    this.save('textSize', size);
  }

  private save(key: keyof typeof KEYS, value: boolean | string): void {
    this.changed.add(key);
    this.prefs.set(KEYS[key], String(value)).then(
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
      this.prefs.get(KEYS.colloquial),
      this.prefs.get(KEYS.marking),
      this.prefs.get(KEYS.theme),
      this.prefs.get(KEYS.textSize),
      this.prefs.get(KEYS.paragraphs),
      this.prefs.get(KEYS.numbers),
      this.prefs.get(KEYS.listen),
      this.prefs.get(KEYS.punctuation),
    ]).catch(() => null);
    if (!stored) return; // Storage not readable: the defaults stay.
    const [
      negar,
      suggestions,
      updates,
      learn,
      colloquial,
      marking,
      theme,
      textSize,
      paragraphs,
      numbers,
      listen,
      punctuation,
    ] = stored;
    if (punctuation !== null && !this.changed.has('punctuation')) {
      this.punctuation.set(punctuation === 'true');
    }
    if (listen !== null && !this.changed.has('listen')) this.listen.set(listen === 'true');
    if (numbers !== null && !this.changed.has('numbers')) this.numbers.set(numbers === 'true');
    if (paragraphs !== null && !this.changed.has('paragraphs')) {
      this.paragraphs.set(paragraphs === 'true');
    }
    if (isTheme(theme) && !this.changed.has('theme')) this.theme.set(theme);
    if (isTextSize(textSize) && !this.changed.has('textSize')) this.textSize.set(textSize);
    if (isLevel(marking) && !this.changed.has('marking')) this.marking.set(marking);
    if (isMode(colloquial) && !this.changed.has('colloquial')) this.colloquial.set(colloquial);
    if (learn !== null && !this.changed.has('learn')) this.learn.set(learn === 'true');
    if (updates !== null && !this.changed.has('updates')) this.updates.set(updates === 'true');
    if (negar !== null && !this.changed.has('negar')) this.negar.set(negar === 'true');
    if (suggestions !== null && !this.changed.has('suggestions')) {
      this.suggestions.set(suggestions === 'true');
    }
  }
}

const isMode = (v: string | null): v is ColloquialMode =>
  v === 'keep' || v === 'offer' || v === 'replace';

const isTheme = (v: string | null): v is Theme => v === 'system' || v === 'light' || v === 'dark';

const isTextSize = (v: string | null): v is TextSize =>
  v === 'normal' || v === 'large' || v === 'larger';

const isLevel = (v: string | null): v is MarkingLevel => v === 'few' || v === 'unknown';
