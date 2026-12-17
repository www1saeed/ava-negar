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
        provideAvaNegar({ asr: 'mock' }),
        { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'fa' }) },
        { provide: KEYBOARD_PREFS, useValue: memoryStore({}) },
      ],
    });
    await TestBed.inject(I18n).ready;
    const fixture = TestBed.createComponent(TranscriberPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const editor = root.querySelector('textarea')!;
    editor.value = text;
    editor.dispatchEvent(new Event('input'));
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

  it('marks nothing with Negar turned off', async () => {
    const { fixture, root } = await setup('سد تومان');
    fixture.componentRef.injector.get(TranscriberStore).setNegarEnabled(false);
    await fixture.whenStable();
    expect(root.querySelector('.mark-uncertain')).toBeNull();
  });
});
