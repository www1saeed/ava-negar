import { computed, DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { AppSettings, type TextSize } from './app-settings';

const EDITOR_FONT_SIZE: Record<TextSize, string> = {
  normal: '1.125rem',
  large: '1.375rem',
  larger: '1.75rem',
};

/** Puts the theme and the text size from the settings on the page; `styles.css` does the rest. */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly settings = inject(AppSettings);
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly systemDark = signal(false);

  readonly dark = computed(() => {
    const theme = this.settings.theme();
    return theme === 'system' ? this.systemDark() : theme === 'dark';
  });

  constructor() {
    const query = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
    this.systemDark.set(query?.matches ?? false);
    query?.addEventListener?.('change', (e) => this.systemDark.set(e.matches));

    effect(() => {
      const dark = this.dark();
      this.root.dataset['theme'] = dark ? 'dark' : 'light';
      // The icons of the status bar lie on the app's background.
      if (Capacitor.isNativePlatform()) {
        const style = dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
        SystemBars.setStyle({ style }).catch(() => undefined);
      }
    });
    effect(() => {
      const size = EDITOR_FONT_SIZE[this.settings.textSize()];
      this.root.style.setProperty('--editor-font-size', size);
    });
  }
}
