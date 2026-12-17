import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { CharacterBar } from './character-bar';
import { KEYBOARD_PREFS, KeyboardSettings } from './keyboard-settings';
import { PersianKeyboard } from './persian-keyboard';
import { ZWNJ } from './persian-layout';
import { FocusWithin } from './focus-within.directive';
import { PersianTyping } from './persian-typing.directive';

@Component({
  imports: [PersianKeyboard, CharacterBar, PersianTyping],
  template: `
    <textarea #editor [appPersianTyping]="physical()" (input)="text.set(editor.value)"></textarea>
    <app-persian-keyboard [target]="editor" />
    <app-character-bar [target]="editor" />
  `,
})
class Host {
  readonly physical = signal(false);
  readonly text = signal('');
}

describe('Persian input helpers', () => {
  let host: Host;
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;
  let editor: HTMLTextAreaElement;

  const press = (label: string, scope = 'app-persian-keyboard') => {
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>(`${scope} button`)).find(
      (b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
    );
    if (!button) throw new Error(`no key ${label}`);
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    button.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true); // the editor keeps the focus
    button.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: KEYBOARD_PREFS, useValue: memoryStore() },
        // The tests press keys by their Persian names.
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'fa' }) },
      ],
    });
    await TestBed.inject(I18n).ready;
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    root = fixture.nativeElement;
    document.body.append(root);
    await fixture.whenStable();
    editor = root.querySelector('textarea')!;
    editor.focus();
  });

  afterEach(() => root.remove());

  it('types a word with the on-screen keyboard, with half-space and backspace', () => {
    for (const key of ['م', 'ی', 'نیم‌فاصله', 'ش', 'و', 'د', 'ر', 'پاک کردن نویسهٔ پیشین'])
      press(key);
    expect(editor.value).toBe(`می${ZWNJ}شود`);
    expect(host.text()).toBe(editor.value);
  });

  it('inserts at the cursor and replaces the selection', () => {
    editor.value = 'سلام دنیا';
    editor.setSelectionRange(5, 9);
    press('ع');
    expect(editor.value).toBe('سلام ع');
  });

  it('releases Shift after one character and switches the digits', () => {
    press('شیفت');
    press('ژ');
    press('ز');
    press('۱');
    press('ارقام لاتین');
    press('1');
    expect(editor.value).toBe('ژز۱1');
  });

  it('keeps the character bar right to left in every interface language', () => {
    expect(root.querySelector('app-character-bar [role=toolbar]')?.getAttribute('dir')).toBe('rtl');
  });

  it('inserts punctuation from the character bar and converts digits', () => {
    editor.value = '1403';
    editor.setSelectionRange(4, 4);
    press('نشانهٔ پرسش', 'app-character-bar');
    press('تبدیل ارقام فارسی و لاتین در متن برگزیده', 'app-character-bar');
    expect(editor.value).toBe('۱۴۰۳؟');
  });

  it('lets the physical keyboard type Persian only when switched on', async () => {
    const key = (code: string, init: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init });
      editor.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(key('KeyS')).toBe(false);
    host.physical.set(true);
    await TestBed.inject(KeyboardSettings).ready;
    TestBed.tick();
    expect(key('KeyS')).toBe(true);
    expect(key('KeyH', { shiftKey: true })).toBe(true);
    expect(key('KeyC', { ctrlKey: true })).toBe(false); // shortcuts pass through
    expect(key('Enter')).toBe(false);
    expect(editor.value).toBe('سآ');
  });
});

describe('KeyboardSettings', () => {
  it('remembers the switches', async () => {
    const prefs = memoryStore({ 'keyboard.visible': 'true' });
    TestBed.configureTestingModule({ providers: [{ provide: KEYBOARD_PREFS, useValue: prefs }] });
    const settings = TestBed.inject(KeyboardSettings);
    await settings.ready;
    expect(settings.keyboardVisible()).toBe(true);
    settings.setPhysicalPersian(true);
    expect(await prefs.get('keyboard.physicalPersian')).toBe('true');
  });
});

@Component({
  imports: [FocusWithin],
  template: `
    <div (appFocusWithin)="focused.set($event)">
      <textarea></textarea>
      <button type="button">نیم‌فاصله</button>
    </div>
    <input />
  `,
})
class FocusHost {
  readonly focused = signal(false);
}

describe('FocusWithin', () => {
  it('stays focused while the focus moves from the editor into the bar (Tab)', async () => {
    const fixture = TestBed.createComponent(FocusHost);
    const root: HTMLElement = fixture.nativeElement;
    document.body.append(root);
    await fixture.whenStable();
    const [editor, key, outside] = ['textarea', 'button', 'input'].map(
      (s) => root.querySelector(s) as HTMLElement,
    );
    const changes: boolean[] = [];
    const record = () => changes.push(fixture.componentInstance.focused());
    editor.focus();
    record();
    key.focus();
    record();
    outside.focus();
    record();
    expect(changes).toEqual([true, true, false]);
    root.remove();
  });
});
