import { TestBed } from '@angular/core/testing';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { APP_PREFS, AppSettings } from './app-settings';
import { Appearance } from './appearance';

describe('Appearance', () => {
  let onChange: (e: { matches: boolean }) => void;
  const root = document.documentElement;

  async function start(stored: Record<string, string>, systemDark: boolean) {
    vi.stubGlobal('matchMedia', () => ({
      matches: systemDark,
      addEventListener: (_: string, listener: typeof onChange) => (onChange = listener),
    }));
    TestBed.configureTestingModule({
      providers: [{ provide: APP_PREFS, useValue: memoryStore(stored) }],
    });
    TestBed.inject(Appearance);
    const settings = TestBed.inject(AppSettings);
    await settings.ready;
    TestBed.tick();
    return settings;
  }

  afterEach(() => {
    localStorage.removeItem('ava.theme');
    vi.unstubAllGlobals();
    delete root.dataset['theme'];
    root.style.removeProperty('--editor-font-size');
  });

  it('follows the device until a theme is chosen', async () => {
    const settings = await start({}, true);
    expect(root.dataset['theme']).toBe('dark');
    onChange({ matches: false });
    TestBed.tick();
    expect(root.dataset['theme']).toBe('light');
    settings.setTheme('dark');
    TestBed.tick();
    expect(root.dataset['theme']).toBe('dark');
  });

  it('restores the stored theme and text size, whatever the device says', async () => {
    await start({ 'app.theme': 'light', 'app.textSize': 'large' }, true);
    expect(root.dataset['theme']).toBe('light');
    expect(root.style.getPropertyValue('--editor-font-size')).toBe('1.375rem');
    expect(localStorage.getItem('ava.theme')).toBe('light'); // For the script in index.html.
  });

  it('ignores stored values it does not know', async () => {
    const settings = await start({ 'app.theme': 'pink', 'app.textSize': '99' }, false);
    expect(settings.theme()).toBe('system');
    expect(root.style.getPropertyValue('--editor-font-size')).toBe('1.125rem');
  });
});
