import { APP_PREFS } from '../../core/settings/app-settings';
import { TestBed } from '@angular/core/testing';
import { provideAvaNegar } from '../../core/di/providers';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { TranscriberPage } from '../transcriber/transcriber.page';
import { TranscriberStore } from '../transcriber/transcriber.store';
import { KEYBOARD_PREFS } from '../keyboard/keyboard-settings';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('word suggestions in the editor', () => {
  async function setup(text: string) {
    TestBed.configureTestingModule({
      imports: [TranscriberPage],
      providers: [
        provideAvaNegar({ asr: 'mock', contextModel: false }),
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'fa' }) },
        { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
        { provide: APP_PREFS, useValue: memoryStore({}) },
      ],
    });
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(TranscriberPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const editor = root.querySelector('textarea')!;
    // As a dictation: text the app inserts, not text the user typed.
    await fixture.componentRef.injector.get(TranscriberStore)['append'](text);
    await wait(400);
    await fixture.whenStable();
    return { fixture, root, editor };
  }

  it('underlines words in doubt in the layer behind the editor', async () => {
    const { root } = await setup('سد تومان پول داد');
    const marks = root.querySelectorAll('.mark-uncertain');
    expect(Array.from(marks).map((m) => m.textContent)).toEqual(['سد']);
    expect(marks[0].closest('[aria-hidden="true"]')).not.toBeNull();
    expect(root.querySelector('[role="status"][aria-live="polite"]')?.textContent).toContain(
      'یک واژهٔ نامطمئن',
    );
  });

  it('shows the variants of the word at the cursor and puts the chosen one in its place', async () => {
    const { fixture, root, editor } = await setup('سد تومان پول داد');
    editor.focus();
    editor.setSelectionRange(1, 1);
    editor.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    const bar = root.querySelector('app-suggestion-bar [role="toolbar"]') as HTMLElement;
    expect(bar.getAttribute('aria-label')).toContain('سد');
    const option = Array.from(bar.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('صد'),
    )!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    option.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    option.click();
    await fixture.whenStable();
    expect(editor.value).toBe('صد تومان پول داد');
    expect(fixture.componentRef.injector.get(TranscriberStore).text()).toBe('صد تومان پول داد');
    await wait(400);
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).toBeNull();
  });

  it('marks an unknown word without suggestions and lets the user type its replacement', async () => {
    const { fixture, root, editor } = await setup('او زنبلیک گفت');
    expect(Array.from(root.querySelectorAll('.mark-unknown')).map((m) => m.textContent)).toEqual([
      'زنبلیک',
    ]);
    editor.focus();
    editor.setSelectionRange(5, 5);
    editor.dispatchEvent(new Event('click'));
    await wait(50);
    await fixture.whenStable();
    const bar = root.querySelector('app-suggestion-bar') as HTMLElement;
    expect(bar.textContent).toContain('پیشنهادی نیست');
    const type = Array.from(bar.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'نوشتن',
    )!;
    type.click();
    await fixture.whenStable();
    const field = bar.querySelector('input')!;
    expect(field.value).toBe('زنبلیک');
    field.value = 'زنبیل';
    // Esc for an input method's candidates keeps the field and the draft.
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    await fixture.whenStable();
    expect(bar.querySelector('input')?.value).toBe('زنبیل');
    bar.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(editor.value).toBe('او زنبیل گفت');
    await wait(400);
    await fixture.whenStable();
    expect(root.querySelector('.mark-unknown')).toBeNull();
  });

  it('opens a word that looks right and offers spellings found on demand', async () => {
    const { fixture, root, editor } = await setup('من به خانه رفتم');
    expect(root.querySelector('.mark-uncertain, .mark-unknown')).toBeNull();
    editor.focus();
    editor.setSelectionRange(7, 7);
    editor.dispatchEvent(new Event('click'));
    await wait(50);
    await fixture.whenStable();
    const bar = root.querySelector('app-suggestion-bar [role="toolbar"]') as HTMLElement;
    expect(bar.getAttribute('aria-label')).toContain('خانه');
    expect(bar.textContent).toContain('اصلاح این واژه');
    expect(bar.textContent).toContain('شانه');
    // Nothing marked, nothing to keep.
    expect(bar.textContent).not.toContain('همین بماند');
  });

  it('keeps a word as it is on request', async () => {
    const { fixture, root, editor } = await setup('سد تومان');
    editor.focus();
    editor.setSelectionRange(1, 1);
    editor.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    const keep = Array.from(root.querySelectorAll('app-suggestion-bar button')).find(
      (b) => b.textContent?.trim() === 'همین بماند',
    ) as HTMLButtonElement;
    keep.click();
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).toBeNull();
    expect(editor.value).toBe('سد تومان');
    // Not marked any more, but its variants are still one tap away.
    expect(root.querySelector('app-suggestion-bar')).not.toBeNull();
  });

  it('does not mark a word the user typed over', async () => {
    const { fixture, root, editor } = await setup('صد تومان پول داد و سد بزرگ');
    const before = Array.from(root.querySelectorAll('.mark-uncertain'));
    expect(before.map((m) => m.textContent)).toEqual(['صد', 'سد']);
    editor.value = 'سد تومان پول داد و سد بزرگ';
    editor.dispatchEvent(new Event('input'));
    await wait(400);
    await fixture.whenStable();
    // The typed word stays unmarked; the untouched سد later on still is.
    const marks = Array.from(root.querySelectorAll('.mark-uncertain'));
    expect(marks.map((m) => m.textContent)).toEqual(['سد']);
    expect(editor.value.indexOf('سد بزرگ')).toBeGreaterThan(0);
  });

  it('moves through the variants with the arrow keys, right to left', async () => {
    const { fixture, root, editor } = await setup('منوک');
    editor.focus();
    editor.setSelectionRange(1, 1);
    editor.dispatchEvent(new Event('click'));
    await fixture.whenStable();
    const bar = root.querySelector('app-suggestion-bar [role="toolbar"]') as HTMLElement;
    expect(bar.getAttribute('dir')).toBe('rtl');
    const buttons = Array.from(bar.querySelectorAll('button'));
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[0]]);
    buttons[0].focus();
    const key = (k: string) => {
      const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(e);
      return e;
    };
    expect(key('ArrowLeft').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(buttons[1]);
    key('ArrowRight');
    expect(document.activeElement).toBe(buttons[0]);
    key('ArrowRight');
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    key('Home');
    expect(document.activeElement).toBe(buttons[0]);
    await fixture.whenStable();
    expect(buttons[0].tabIndex).toBe(0);
  });

  it('names every icon button and offers an undo after clearing', async () => {
    const { fixture, root, editor } = await setup('سد تومان');
    const unnamed = Array.from(root.querySelectorAll('button.btn-icon')).filter(
      (b) => !b.getAttribute('aria-label') || b.textContent?.trim(),
    );
    expect(unnamed).toEqual([]);
    root.querySelector<HTMLButtonElement>('button[aria-label="پاک کردن"]')!.click();
    await fixture.whenStable();
    expect(editor.value).toBe('');
    const undo = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('برگرداندن'),
    )!;
    undo.click();
    await fixture.whenStable();
    expect(editor.value).toBe('سد تومان');
    // Typing after Clear takes the undo away, so it cannot replace the new text.
    root.querySelector<HTMLButtonElement>('button[aria-label="پاک کردن"]')!.click();
    await fixture.whenStable();
    editor.value = 'سلام';
    editor.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(
      Array.from(root.querySelectorAll('button')).some((b) => b.textContent?.includes('برگرداندن')),
    ).toBe(false);
  });

  it('marks nothing with Negar turned off', async () => {
    const { fixture, root } = await setup('سد تومان');
    fixture.componentRef.injector.get(TranscriberStore).setNegarEnabled(false);
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).toBeNull();
  });
});
