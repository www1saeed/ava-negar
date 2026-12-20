import { TestBed } from '@angular/core/testing';
import { provideAvaNegar } from '../../core/di/providers';
import { UPDATE_CHECKER } from '../../core/di/tokens';
import type { AvailableUpdate, UpdateChecker } from '../../core/domain';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { KEYBOARD_PREFS } from '../keyboard/keyboard-settings';
import { TranscriberPage } from '../transcriber/transcriber.page';
import { TranscriberStore } from '../transcriber/transcriber.store';
import { CARRY_OVER, UpdateStore } from './update.store';

const update: AvailableUpdate = { version: '0.2.0', action: 'open', url: 'https://example.org/r' };

function fakeChecker(result: AvailableUpdate | null = update) {
  return { check: vi.fn(async () => result), activate: vi.fn(async () => undefined) };
}

function setup(checker: UpdateChecker, prefs = memoryStore({})) {
  TestBed.configureTestingModule({
    imports: [TranscriberPage],
    providers: [
      provideAvaNegar({ asr: 'mock' }),
      { provide: UPDATE_CHECKER, useValue: checker },
      { provide: APP_PREFS, useValue: prefs },
      { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
      { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
    ],
  });
}

describe('UpdateStore', () => {
  it('looks for a new version when the app opens, once', async () => {
    const checker = fakeChecker();
    setup(checker);
    const store = TestBed.inject(UpdateStore);
    await store.start();
    await store.start();
    expect(store.available()).toEqual(update);
    expect(checker.check).toHaveBeenCalledTimes(1);
    store.dismiss();
    expect(store.available()).toBeNull();
  });

  it('joins a check that is still running and keeps a dismissal for the session', async () => {
    let answer!: (u: AvailableUpdate | null) => void;
    const checker = {
      check: vi.fn(() => new Promise<AvailableUpdate | null>((r) => (answer = r))),
    };
    setup(checker);
    const store = TestBed.inject(UpdateStore);
    const first = store.start();
    await TestBed.inject(AppSettings).ready;
    await new Promise((r) => setTimeout(r));
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise((r) => setTimeout(r));
    expect(checker.check).toHaveBeenCalledTimes(1);
    store.dismiss();
    answer(update);
    await first;
    expect(store.available()).toBeNull();
  });

  it('shows a version that got ready on its own', async () => {
    let ready!: (u: AvailableUpdate) => void;
    const checker = { ...fakeChecker(null), onReady: (cb: typeof ready) => (ready = cb) };
    setup(checker);
    const store = TestBed.inject(UpdateStore);
    await store.start();
    ready({ action: 'reload' });
    expect(store.available()).toEqual({ action: 'reload' });
  });

  it('does not look with the setting off', async () => {
    const checker = fakeChecker();
    setup(checker, memoryStore({ 'app.updates': 'false' }));
    const store = TestBed.inject(UpdateStore);
    await store.start();
    expect(checker.check).not.toHaveBeenCalled();
    expect(store.available()).toBeNull();
  });

  it('looks again when the app comes back to the front', async () => {
    const checker = fakeChecker(null);
    setup(checker);
    const store = TestBed.inject(UpdateStore);
    await store.start();
    document.dispatchEvent(new Event('visibilitychange'));
    await TestBed.inject(AppSettings).ready;
    await new Promise((r) => setTimeout(r));
    expect(checker.check).toHaveBeenCalledTimes(2);
  });
});

describe('update notice', () => {
  afterEach(() => sessionStorage.clear());

  async function render(checker: UpdateChecker) {
    setup(checker);
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(TranscriberPage);
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('offers the download on Android and opens the release page', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const { fixture, root } = await render(fakeChecker());
    expect(root.textContent).toContain('AVA Negar 0.2.0 is available.');
    const download = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Download',
    )!;
    download.click();
    await fixture.whenStable();
    expect(open).toHaveBeenCalledWith(update.url, '_blank', 'noopener');
    expect(root.textContent).not.toContain('is available');
  });

  it('can be put off', async () => {
    const { fixture, root } = await render(fakeChecker());
    root.querySelector<HTMLButtonElement>('button[aria-label="Not now"]')!.click();
    await fixture.whenStable();
    expect(root.textContent).not.toContain('is available');
  });

  it('shows nothing when there is no new version', async () => {
    const { root } = await render(fakeChecker(null));
    expect(root.querySelector('[role="status"]')?.textContent).not.toContain('available');
  });

  it('does not reload while recording', async () => {
    const reload = { ...fakeChecker({ action: 'reload' }) };
    const { fixture, root } = await render(reload);
    const store = fixture.componentRef.injector.get(TranscriberStore);
    store.recordingStatus.set('recording');
    await fixture.whenStable();
    const button = Array.from(root.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Reload',
    )!;
    expect(button.disabled).toBe(true);
  });

  it('keeps the page when the text cannot be stored for the reload', async () => {
    const reload = { ...fakeChecker({ action: 'reload' }) };
    const { fixture, root } = await render(reload);
    const store = fixture.componentRef.injector.get(TranscriberStore);
    store.load('متن', 'متن');
    await fixture.whenStable();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError');
    });
    Array.from(root.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Reload')!
      .click();
    await fixture.whenStable();
    expect(reload.activate).not.toHaveBeenCalled();
    expect(root.textContent).toContain('could not be kept');
    expect(root.textContent).toContain('Reload without text');
    vi.restoreAllMocks();
  });

  it('carries the editor text over a reload into the new version', async () => {
    sessionStorage.setItem(CARRY_OVER, JSON.stringify({ text: 'متن ویرایش‌شده', raw: 'متن خام' }));
    const { fixture } = await render(fakeChecker(null));
    const store = fixture.componentRef.injector.get(TranscriberStore);
    expect([store.text(), store.rawText()]).toEqual(['متن ویرایش‌شده', 'متن خام']);
    expect(sessionStorage.getItem(CARRY_OVER)).toBeNull();
  });

  it('carries the open gaps over a reload, and only places that still hold a gap', async () => {
    const text = 'صبر کن… سال … بود';
    sessionStorage.setItem(CARRY_OVER, JSON.stringify({ text, raw: 'خام', gaps: [12, 3, 'x'] }));
    const { fixture } = await render(fakeChecker(null));
    const store = fixture.componentRef.injector.get(TranscriberStore);
    expect(store.text()).toBe(text);
    expect(store.openGaps()).toEqual([12]);
  });
});
