import { TestBed } from '@angular/core/testing';
import { provideAvaNegar } from '../../core/di/providers';
import { PLAY_BUILD } from '../../core/di/tokens';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { KEYBOARD_PREFS } from '../keyboard/keyboard-settings';
import { LearnedCorrections } from '../learning/learned-corrections';
import { TranscriberPage } from '../transcriber/transcriber.page';
import { TranscriberStore } from '../transcriber/transcriber.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('AppSettings', () => {
  it('remembers the text settings on the device', async () => {
    const prefs = memoryStore({ 'text.suggestions': 'false' });
    TestBed.configureTestingModule({ providers: [{ provide: APP_PREFS, useValue: prefs }] });
    const settings = TestBed.inject(AppSettings);
    await settings.ready;
    expect([settings.negar(), settings.suggestions()]).toEqual([true, false]);
    settings.setNegar(false);
    expect(await prefs.get('text.negar')).toBe('false');
  });
});

describe('AppSettings, edge cases', () => {
  it('keeps a choice made while the stored value is still loading', async () => {
    const pending: ((v: string | null) => void)[] = [];
    const prefs = {
      get: () => new Promise<string | null>((r) => pending.push(r)),
      set: async () => undefined,
    };
    TestBed.configureTestingModule({ providers: [{ provide: APP_PREFS, useValue: prefs }] });
    const settings = TestBed.inject(AppSettings);
    settings.setNegar(false);
    pending.forEach((release) => release('true'));
    await settings.ready;
    expect(settings.negar()).toBe(false);
  });

  it('says so when a choice cannot be stored, and keeps it for now', async () => {
    const prefs = {
      get: async () => null,
      set: () => Promise.reject(new Error('blocked')),
    };
    TestBed.configureTestingModule({ providers: [{ provide: APP_PREFS, useValue: prefs }] });
    const settings = TestBed.inject(AppSettings);
    settings.setSuggestions(false);
    await new Promise((r) => setTimeout(r));
    expect(settings.saveFailed()).toBe(true);
    expect(settings.suggestions()).toBe(false);
  });
});

describe('settings dialog', () => {
  async function setup(prefs = memoryStore({}), playBuild = false) {
    TestBed.configureTestingModule({
      imports: [TranscriberPage],
      providers: [
        provideAvaNegar({ asr: 'mock' }),
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
        { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
        { provide: APP_PREFS, useValue: prefs },
        { provide: PLAY_BUILD, useValue: playBuild },
      ],
    });
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(TranscriberPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const open = async () => {
      root.querySelector<HTMLButtonElement>('button[aria-label="Settings"]')!.click();
      await fixture.whenStable();
      return root.querySelector('app-settings-dialog') as HTMLElement;
    };
    const store = fixture.componentRef.injector.get(TranscriberStore);
    return { fixture, root, open, store };
  }

  const checkbox = (dialog: HTMLElement, label: string) =>
    Array.from(dialog.querySelectorAll('label'))
      .find((l) => l.textContent?.includes(label))!
      .querySelector('input') as HTMLInputElement;

  it('groups all settings and names the active model', async () => {
    const { open } = await setup();
    const dialog = await open();
    expect(dialog.querySelector('dialog')!.getAttribute('aria-labelledby')).toBe('settings-title');
    const legends = Array.from(dialog.querySelectorAll('legend')).map((l) => l.textContent?.trim());
    expect(legends).toEqual([
      'Text',
      'Marked words',
      'Colloquial words',
      'Learned corrections',
      'Input',
      'Speech model',
      'App',
    ]);
    expect(dialog.querySelector('select#settings-language')).not.toBeNull();
    expect(dialog.textContent).toMatch(/Manage models/);
    // The title names the switch; the hint only describes it.
    const negar = checkbox(dialog, 'Clean up with Negar');
    const label = dialog.querySelector('#' + negar.getAttribute('aria-labelledby'))!;
    expect(label.textContent?.trim()).toBe('Clean up with Negar');
    expect(negar.getAttribute('aria-describedby')).toBe('negar-hint');
  });

  it('turns Negar and the word suggestions off, and keeps the choice', async () => {
    const prefs = memoryStore({});
    const { fixture, root, open, store } = await setup(prefs);
    await store['append']('خاست برود');
    await wait(400);
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).not.toBeNull();

    const dialog = await open();
    const suggestions = checkbox(dialog, 'Word suggestions');
    suggestions.click();
    await wait(400);
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).toBeNull();
    expect(await prefs.get('text.suggestions')).toBe('false');

    checkbox(dialog, 'Clean up with Negar').click();
    await fixture.whenStable();
    expect(store.negarEnabled()).toBe(false);
    expect(suggestions.disabled).toBe(true);
    // The quick switch under the editor shows the same setting.
    const quick = Array.from(root.querySelectorAll('label'))
      .find((l) => l.textContent?.includes('Auto-edit with Negar'))!
      .querySelector('input') as HTMLInputElement;
    expect(quick.checked).toBe(false);
    expect(await prefs.get('text.negar')).toBe('false');
  });

  it('with suggestions off, new text is cleaned but not corrected', async () => {
    const { store } = await setup(memoryStore({ 'text.suggestions': 'false' }));
    await TestBed.inject(AppSettings).ready;
    await store['append']('این موزوع');
    expect(store.text()).toBe('این موزوع');
  });

  it('lists learned corrections, imports a file and deletes all after a second click', async () => {
    const { fixture, open } = await setup();
    const learned = TestBed.inject(LearnedCorrections);
    learned.learn('موزوع', 'موضوع', { prev: 'این' });
    const dialog = await open();
    const panel = dialog.querySelector('app-learned-panel') as HTMLElement;
    expect(panel.textContent).toContain('learned correction');
    const button = (label: string) =>
      Array.from(panel.querySelectorAll('button')).find((b) => b.textContent?.trim() === label)!;
    button('Manage').click();
    await fixture.whenStable();
    const manager = panel.querySelector('app-learned-dialog') as HTMLElement;
    expect(manager.textContent).toContain('after “\u2068این\u2069”');
    (manager.querySelector('button[aria-label="Close"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(panel.querySelector('app-learned-dialog')).toBeNull();

    const input = panel.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File([JSON.stringify({ salam: 'سلام' })], 'c.json');
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 20));
    await fixture.whenStable();
    expect(learned.size()).toBe(2);
    expect(panel.textContent).toContain('corrections imported');

    button('Delete all').click();
    await fixture.whenStable();
    expect(learned.size()).toBe(2);
    button('Really delete all?').click();
    await fixture.whenStable();
    expect(learned.size()).toBe(0);
  });

  it('turns the update check off', async () => {
    const prefs = memoryStore({});
    const { open } = await setup(prefs);
    const dialog = await open();
    const updates = checkbox(dialog, 'Check for updates');
    expect(updates.checked).toBe(true);
    expect(dialog.textContent).toContain('only its own website');
    updates.click();
    expect(TestBed.inject(AppSettings).updates()).toBe(false);
    expect(await prefs.get('app.updates')).toBe('false');
  });

  it('leads to the privacy policy, from the About page too', async () => {
    const { fixture, root, open } = await setup();
    const link = 'a[href="https://ava.1irani.com/en/privacy"]';
    expect((await open()).querySelector(link)?.textContent).toContain('Privacy policy');
    root.querySelector<HTMLButtonElement>('button[aria-label="About"]')!.click();
    await fixture.whenStable();
    expect(root.querySelector(`app-info-panel ${link}`)).not.toBeNull();
    expect(root.querySelector('app-info-panel a[href$="/download"]')).not.toBeNull();
  });

  it('leaves updates to Google Play in the build for it: no setting, no link to the APK', async () => {
    const { fixture, root, open } = await setup(memoryStore({}), true);
    const dialog = await open();
    expect(dialog.querySelector('#updates-label')).toBeNull();
    root.querySelector<HTMLButtonElement>('button[aria-label="About"]')!.click();
    await fixture.whenStable();
    const info = root.querySelector('app-info-panel') as HTMLElement;
    expect(info.querySelector('a[href$="/download"]')).toBeNull();
    expect(info.textContent).not.toContain('Check for updates');
    expect(info.querySelector('a[href$="/privacy"]')).not.toBeNull();
  });

  it('opens the model management and the About page from the dialog', async () => {
    const { fixture, root, open } = await setup();
    let dialog = await open();
    Array.from(dialog.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('Manage models'))!
      .click();
    await fixture.whenStable();
    expect(root.querySelector('app-settings-dialog')).toBeNull();
    expect(root.querySelector('app-model-settings')).not.toBeNull();

    dialog = await open();
    Array.from(dialog.querySelectorAll('button'))
      .find((b) => b.textContent?.includes('About AVA Negar'))!
      .click();
    await fixture.whenStable();
    expect(root.querySelector('app-settings-dialog')).toBeNull();
    expect(root.querySelector('app-info-panel')).not.toBeNull();
  });
});
