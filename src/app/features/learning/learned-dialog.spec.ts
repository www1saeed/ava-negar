import { TestBed } from '@angular/core/testing';
import { I18N_PREFS, I18n } from '../../core/i18n/i18n';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { LEARNED_PREFS, LearnedCorrections } from './learned-corrections';
import { LearnedDialog } from './learned-dialog';

async function setup(fill: (learned: LearnedCorrections) => void) {
  TestBed.configureTestingModule({
    imports: [LearnedDialog],
    providers: [
      { provide: I18N_PREFS, useValue: memoryStore({ 'app.language': 'en' }) },
      { provide: LEARNED_PREFS, useValue: memoryStore({}) },
    ],
  });
  await TestBed.inject(I18n).ready;
  const learned = TestBed.inject(LearnedCorrections);
  await learned.ready;
  fill(learned);
  const fixture = TestBed.createComponent(LearnedDialog);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  // By its text, or by its name for an icon button (the tooltip gives it).
  const button = (label: string) =>
    Array.from(root.querySelectorAll('button')).find(
      (b) =>
        b.textContent?.trim() === label || (b.getAttribute('aria-label') ?? '').startsWith(label),
    )!;
  const selectPage = async () => {
    const box = Array.from(root.querySelectorAll('label'))
      .find((l) => l.textContent?.includes('Select this page'))!
      .querySelector('input')!;
    box.click();
    await fixture.whenStable();
  };
  const rows = () => Array.from(root.querySelectorAll('li')).map((li) => li.textContent ?? '');
  const status = () => root.querySelector('[role="status"]')?.textContent ?? '';
  const type = async (
    input: HTMLInputElement | HTMLSelectElement,
    value: string,
    event = 'input',
  ) => {
    input.value = value;
    input.dispatchEvent(new Event(event));
    await fixture.whenStable();
  };
  return { fixture, root, learned, button, rows, status, type, selectPage };
}

describe('learned corrections dialog', () => {
  it('pages through 2,000 corrections and searches them', async () => {
    const t0 = performance.now();
    const { fixture, root, button, rows, status, type } = await setup((learned) => {
      learned.importJSON(
        JSON.stringify(
          Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`w${i}`, `v${i}`])),
        ),
      );
    });
    expect(performance.now() - t0).toBeLessThan(2000);
    expect(rows()).toHaveLength(50);
    expect(root.textContent).toContain('Page 1 of 40');
    button('Next').click();
    await fixture.whenStable();
    expect(root.textContent).toContain('Page 2 of 40');
    await type(root.querySelector('input[type="search"]')!, 'v1999');
    expect(rows()).toHaveLength(1);
    expect(status()).toContain('1 of 2,000');
    expect(root.textContent).not.toContain('Page ');
  });

  it('edits a correction and its neighbours, and undoes it', async () => {
    const { fixture, root, learned, button, rows } = await setup((l) =>
      l.learn('سد', 'صد', { prev: 'و', next: 'تومان' }),
    );
    expect(rows()).toHaveLength(1);
    button('Edit').click();
    await fixture.whenStable();
    const field = (name: string) => root.querySelector(`input[name="${name}"]`) as HTMLInputElement;
    expect(field('next').value).toBe('تومان');
    field('value').value = 'سدّ';
    field('next').value = '';
    root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(learned.lookup('سد', 'و')).toBe('سدّ');
    expect(learned.lookup('سد', undefined, 'تومان')).toBeUndefined();
    expect(rows()[0]).toContain('after “\u2068و\u2069”');
    expect(rows()[0]).not.toContain('before');
    button('Undo').click();
    await fixture.whenStable();
    expect(learned.lookup('سد', 'و', 'تومان')).toBe('صد');
  });

  it('deletes one or the selected corrections', async () => {
    const { fixture, root, learned, button, rows, selectPage } = await setup((l) => {
      l.learn('a', 'A');
      l.learn('b', 'B');
      l.learn('c', 'C', { prev: 'x' });
    });
    button('Forget').click();
    await fixture.whenStable();
    expect(rows()).toHaveLength(2);
    expect(root.textContent).toContain('Correction deleted.');
    await selectPage();
    button('Delete 2 selected').click();
    await fixture.whenStable();
    expect(learned.size()).toBe(0);
    button('Undo').click();
    await fixture.whenStable();
    // The last change only: the two deleted together come back.
    expect(learned.size()).toBe(2);
  });

  it('drops selected items a new search hides, so deleting takes only the visible', async () => {
    const { fixture, root, learned, button, rows, type, selectPage } = await setup((l) => {
      l.learn('a', 'A');
      l.learn('b', 'B');
    });
    await selectPage();
    await type(root.querySelector('input[type="search"]')!, 'b');
    expect(rows()).toHaveLength(1);
    button('Delete 1 selected').click();
    await fixture.whenStable();
    expect(learned.lookup('a')).toBe('A');
    expect(learned.lookup('b')).toBeUndefined();
  });

  it('keeps the keyboard in the list after deleting a row', async () => {
    const { fixture, root } = await setup((l) => {
      l.learn('a', 'A');
      l.learn('b', 'B');
      l.learn('c', 'C');
    });
    // Only an element in the document, in an open dialog, takes focus (the test DOM has no showModal).
    document.body.appendChild(root);
    root.querySelector('dialog')!.setAttribute('open', '');
    const deletes = () => Array.from(root.querySelectorAll<HTMLElement>('[data-delete]'));
    deletes()[1].focus();
    deletes()[1].click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(deletes()[1]);
    deletes()[1].click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(deletes()[0]);
    deletes()[0].click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('input[type="search"]'));
    root.remove();
  });

  it('filters corrections with neighbouring words', async () => {
    const { root, rows, type } = await setup((l) => {
      l.learn('a', 'A');
      l.learn('c', 'C', { prev: 'x' });
    });
    const [, filter] = Array.from(root.querySelectorAll('select'));
    await type(filter, 'context', 'change');
    expect(rows().map((r) => r.includes('C'))).toEqual([true]);
  });
});
