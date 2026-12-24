import { computed, DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { AppSettings, type TextSize } from './app-settings';

const EDITOR_FONT_SIZE: Record<TextSize, string> = {
  normal: '1.125rem',
  large: '1.375rem',
  larger: '1.75rem',
};

/** The choice again, where the script in `index.html` can read it before the app starts. */
const EARLY_THEME = 'ava.theme';

/** Puts the theme and the text size from the settings on the page; `styles.css` does the rest. */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly settings = inject(AppSettings);
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly systemDark = signal(false);

  private readonly loaded = signal(false);

  readonly dark = computed(() => {
    const theme = this.settings.theme();
    return theme === 'system' ? this.systemDark() : theme === 'dark';
  });

  constructor() {
    void this.settings.ready.then(() => this.loaded.set(true));
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.systemDark.set(query?.matches ?? false);
    query?.addEventListener?.('change', (e) => this.systemDark.set(e.matches));

    effect(() => {
      // Until the stored choice is known, what the script in `index.html` has set stays.
      if (!this.loaded()) return;
      this.root.dataset['theme'] = this.dark() ? 'dark' : 'light';
      try {
        localStorage.setItem(EARLY_THEME, this.settings.theme());
      } catch {
        // Only the first moment of the next start may show the other theme.
      }
    });
    effect(() => {
      const size = EDITOR_FONT_SIZE[this.settings.textSize()];
      this.root.style.setProperty('--editor-font-size', size);
    });
  }
}
