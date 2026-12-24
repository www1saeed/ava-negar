import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { App } from './app';
import { provideAvaNegar } from './core/di/providers';
import { SPEECH_TO_TEXT_ENGINE } from './core/di/tokens';
import { I18N_PREFS, I18n } from './core/i18n/i18n';
import { APP_PREFS } from './core/settings/app-settings';
import { ModelSettingsStore } from './features/settings/model-settings.store';
import { TranscriberPage } from './features/transcriber/transcriber.page';
import { TranscriberStore } from './features/transcriber/transcriber.store';
import { memoryStore } from './infrastructure/platform/key-value-store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideAvaNegar({ asr: 'mock' }),
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'fa' }) },
        { provide: APP_PREFS, useValue: memoryStore({}) },
      ],
    }).compileComponents();
  });

  it('renders the Persian transcriber screen', async () => {
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('آوا نگار');
    const textarea = el.querySelector('textarea');
    expect(textarea?.getAttribute('dir')).toBe('rtl');
    expect(textarea?.getAttribute('lang')).toBe('fa');
    expect(el.textContent).toContain('دانلود مدل');
    expect(document.documentElement.dir).toBe('rtl');
  });

  it('switches the interface to English and back, while the editor stays Persian', async () => {
    const i18n = TestBed.inject(I18n);
    await i18n.ready;
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    // The language is in the settings dialog.
    el.querySelector<HTMLButtonElement>('button[aria-label="تنظیمات"]')!.click();
    await fixture.whenStable();
    const select = el.querySelector('app-settings-dialog select') as HTMLSelectElement;
    select.value = 'en';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toContain('AVA Negar');
    expect(el.textContent).toContain('Download model');
    expect(document.documentElement.dir).toBe('ltr');
    const textarea = el.querySelector('textarea');
    expect(textarea?.getAttribute('dir')).toBe('rtl');
    expect(textarea?.getAttribute('lang')).toBe('fa');
    i18n.setLanguage('fa');
    await fixture.whenStable();
    expect(el.querySelector('h1')?.textContent).toContain('آوا نگار');
  });

  it('opens the info page with the version and the website in the current language', async () => {
    const i18n = TestBed.inject(I18n);
    await i18n.ready;
    i18n.setLanguage('de');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const info = el.querySelector<HTMLButtonElement>('button[aria-label="Über"]');
    info!.click();
    await fixture.whenStable();
    const dialog = el.querySelector('app-info-panel') as HTMLElement;
    expect(dialog.textContent).toMatch(/Version \d+\.\d+\.\d+/);
    const hrefs = Array.from(dialog.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('https://ava.1irani.com/de/guide');
    expect(hrefs).toContain('https://negar.1irani.com/');
  });

  it('names the missing model under the main button, which then downloads it', async () => {
    const i18n = TestBed.inject(I18n);
    await i18n.ready;
    i18n.setLanguage('en');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Model not downloaded');
    const main = el.querySelector<HTMLButtonElement>('button[aria-label="Download model"]')!;
    expect(main.disabled).toBe(false);

    // A model started in the settings: the button waits, and the text says why.
    const page = fixture.debugElement.query(By.directive(TranscriberPage));
    const { job } = page.injector.get(ModelSettingsStore);
    job.set({ id: 'other', kind: 'import', percent: 0 });
    await fixture.whenStable();
    expect(main.disabled).toBe(true);
    expect(el.textContent).toContain('Loading a model…');
    job.set(null);
    await fixture.whenStable();

    main.click();
    await vi.waitFor(() => {
      expect(el.querySelector('button[aria-label="Start recording"]:enabled')).not.toBeNull();
    }, 5000);
    await fixture.whenStable();
    expect(el.textContent).toContain('Ready');
    expect(el.textContent).toContain('The Persian model is ready');

    // While recording: the time, and a discard that asks once.
    const press = async (name: string) => {
      const all = Array.from(el.querySelectorAll('button'));
      const button = all.find(
        (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name,
      );
      button!.click();
      await fixture.whenStable();
    };
    await press('Start recording');
    await vi.waitFor(() => expect(el.querySelector('[role=timer]')?.textContent).toBe('0:00'));
    await press('Discard');
    expect(el.querySelector('[role=timer]')).not.toBeNull();
    await press('Really? Discard the recording');
    await vi.waitFor(() => expect(el.querySelector('[role=timer]')).toBeNull());
    expect(el.textContent).toContain('Recording discarded');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Start recording');
    expect(el.querySelector('textarea')!.value).toBe('');
  });

  it('offers the cursor for a dictation until the text changes', async () => {
    const i18n = TestBed.inject(I18n);
    await i18n.ready;
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const page = fixture.debugElement.query(By.directive(TranscriberPage));
    const store = page.injector.get(TranscriberStore);
    const t = i18n.t().editor;
    const editor = el.querySelector('textarea')!;
    const offer = () =>
      [...el.querySelectorAll('button')].find((b) => b.textContent.trim() === t.insertAtCursor);
    const dictate = async (text: string) => {
      const engine = TestBed.inject(SPEECH_TO_TEXT_ENGINE);
      vi.spyOn(engine, 'startRecording').mockResolvedValue(undefined);
      vi.spyOn(engine, 'stopAndTranscribe').mockResolvedValue({
        rawText: text,
        durationMs: 1,
      });
      await store.toggleRecording();
      await store.toggleRecording();
      await fixture.whenStable();
    };
    await store.downloadModel();
    store.setNegarEnabled(false);
    store.load('یک دو سه', 'یک دو سه');
    await fixture.whenStable();

    // Never used: the cursor says nothing.
    editor.setSelectionRange(2, 2);
    await dictate('نو');
    expect(editor.value).toBe('یک دو سه\nنو');
    expect(offer()).toBeUndefined();

    editor.dispatchEvent(new Event('focus'));
    editor.setSelectionRange(2, 2);
    await dictate('باز');
    offer()!.click();
    await fixture.whenStable();
    expect(editor.value).toBe('یک باز دو سه\nنو');
    expect(editor.selectionStart).toBe(6);

    editor.setSelectionRange(2, 2);
    await dictate('دیگر');
    expect(offer()).toBeDefined();
    editor.value += '.';
    editor.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(offer()).toBeUndefined();
  });
});
