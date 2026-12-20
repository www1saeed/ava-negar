import { TestBed } from '@angular/core/testing';
import { provideAvaNegar } from '../../core/di/providers';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { APP_PREFS } from '../../core/settings/app-settings';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { KEYBOARD_PREFS } from '../keyboard/keyboard-settings';
import { TranscriberPage } from '../transcriber/transcriber.page';
import { TranscriberStore } from '../transcriber/transcriber.store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TEXT = 'سد تومان داد و سد تومان گرفت';

describe('quick review of uncertain words', () => {
  async function setup() {
    TestBed.configureTestingModule({
      imports: [TranscriberPage],
      providers: [
        provideAvaNegar({ asr: 'mock', contextModel: false }),
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
        { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
        { provide: APP_PREFS, useValue: memoryStore({}) },
      ],
    });
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(TranscriberPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const editor = root.querySelector('textarea')!;
    await fixture.componentRef.injector.get(TranscriberStore)['append'](TEXT);
    await wait(400);
    await fixture.whenStable();
    const next = () =>
      Array.from(root.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Next uncertain word'),
      )!;
    const status = () => root.querySelector('[role="status"][aria-live="polite"]')?.textContent;
    const key = async (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      editor.dispatchEvent(event);
      await fixture.whenStable();
      return event;
    };
    return { fixture, root, editor, next, status, key };
  }

  it('jumps from word to word with a counter that screen readers hear', async () => {
    const { fixture, root, editor, next, status } = await setup();
    expect(next().textContent).toContain('2');
    expect(status()).toContain('2 uncertain words');

    next().click();
    await fixture.whenStable();
    expect(editor.selectionStart).toBe(2);
    expect(root.querySelector('app-suggestion-bar')).not.toBeNull();
    expect(next().textContent).toContain('1 of 2');
    expect(status()).toContain('Uncertain word 1 of 2');

    next().click();
    await fixture.whenStable();
    expect(editor.selectionStart).toBe(17);
    expect(next().textContent).toContain('2 of 2');
    next().click();
    await fixture.whenStable();
    expect(editor.selectionStart).toBe(2);
  });

  it('moves with Alt+arrows, picks with Alt+digit and keeps with Esc', async () => {
    const { fixture, editor, key } = await setup();
    editor.focus();
    expect((await key({ key: 'ArrowDown', altKey: true })).defaultPrevented).toBe(true);
    expect(editor.selectionStart).toBe(2);
    await key({ key: 'ArrowUp', altKey: true });
    expect(editor.selectionStart).toBe(17);

    await key({ key: '۱', code: 'Digit1', altKey: true });
    expect(editor.value).toBe('سد تومان داد و صد تومان گرفت');
    await wait(400);
    await fixture.whenStable();

    editor.setSelectionRange(1, 1);
    editor.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    expect((await key({ key: 'Escape' })).defaultPrevented).toBe(true);
    expect(editor.value).toBe('سد تومان داد و صد تومان گرفت');
    expect(fixture.nativeElement.querySelector('.mark-uncertain')).toBeNull();
  });

  it('goes on to the next word on a sideways swipe across the bar', async () => {
    const { fixture, root, editor, next } = await setup();
    next().click();
    await fixture.whenStable();
    const bar = root.querySelector('app-suggestion-bar') as HTMLElement;
    const touch = (type: string, x: number) =>
      bar.dispatchEvent(
        new PointerEvent(type, { bubbles: true, pointerType: 'touch', clientX: x, clientY: 10 }),
      );
    touch('pointerdown', 200);
    touch('pointerup', 100);
    await fixture.whenStable();
    expect(editor.selectionStart).toBe(17);
    touch('pointerdown', 100);
    touch('pointerup', 130);
    await fixture.whenStable();
    expect(editor.selectionStart).toBe(17);
  });

  it('ignores ranges that no longer match the text right after an edit', async () => {
    const { fixture, editor, key, next } = await setup();
    // A new line above, typed: the suggestions are not recomputed yet.
    editor.value = 'سلام\n' + editor.value;
    editor.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    editor.focus();
    editor.setSelectionRange(0, 0);
    expect((await key({ key: 'ArrowDown', altKey: true })).defaultPrevented).toBe(false);
    expect(editor.selectionStart).toBe(0);
    expect(next()).toBeUndefined();
    await wait(400);
    await fixture.whenStable();
    await key({ key: 'ArrowDown', altKey: true });
    expect(editor.value.slice(editor.selectionStart - 2, editor.selectionStart)).toBe('سد');
  });

  it('leaves the keys to an input method while it composes', async () => {
    const { fixture, root, editor, key, next } = await setup();
    next().click();
    await fixture.whenStable();
    expect((await key({ key: 'Escape', isComposing: true })).defaultPrevented).toBe(false);
    expect(root.querySelector('.mark-uncertain')).not.toBeNull();
    expect(editor.selectionStart).toBe(2);
  });

  it('claims sideways swipes on the bar only while its variants fit', async () => {
    const { fixture, root, next } = await setup();
    next().click();
    await fixture.whenStable();
    const toolbar = root.querySelector('app-suggestion-bar [role="toolbar"]') as HTMLElement;
    expect(toolbar.classList).toContain('touch-pan-y');
    expect(toolbar.querySelector('[data-swipe]')?.classList).toContain('touch-pan-y');
  });
});
