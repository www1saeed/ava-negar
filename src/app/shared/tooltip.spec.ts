import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Icon } from './icon';
import { LONG_PRESS, Tooltip, TOOLTIP_DELAY } from './tooltip.directive';

@Component({
  imports: [Tooltip, Icon],
  template: `
    <div dir="rtl" lang="fa">
      <button type="button" [appTooltip]="label()" (click)="clicks.set(clicks() + 1)">
        <app-icon name="share" />
      </button>
    </div>
  `,
})
class Host {
  readonly label = signal('اشتراک');
  readonly clicks = signal(0);
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
  return { fixture, button };
}

/** A click from a finger or mouse (detail 1); a keyboard activation has detail 0. */
const tap = (el: HTMLElement) =>
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
const tip = () => document.querySelector<HTMLElement>('.tooltip');
const pointer = (type: string, pointerType = 'touch') =>
  new PointerEvent(type, { pointerType, bubbles: true, cancelable: true });

describe('Tooltip', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.querySelectorAll('.tooltip').forEach((t) => t.remove());
  });

  it('names the control for screen readers and keeps the tooltip out of their way', async () => {
    const { fixture, button } = setup();
    expect(button.getAttribute('aria-label')).toBe('اشتراک');
    fixture.componentInstance.label.set('Teilen');
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Teilen');
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    expect(tip()!.getAttribute('aria-hidden')).toBe('true');
    expect(tip()!.textContent).toBe('Teilen');
  });

  it('shows on hover after a delay, in the text direction, and hides on leave', () => {
    const { button } = setup();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY - 1);
    expect(tip()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(tip()).toMatchObject({ dir: 'rtl', lang: 'fa', textContent: 'اشتراک' });
    button.dispatchEvent(new MouseEvent('mouseleave'));
    expect(tip()).toBeNull();
  });

  it('shows inside an open modal dialog, above the page', () => {
    const { fixture, button } = setup();
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);
    dialog.appendChild(fixture.nativeElement);
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    expect(tip()!.parentElement).toBe(dialog);
    dialog.remove();
  });

  it('hides on Escape and on scrolling', () => {
    const { button } = setup();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tip()).toBeNull();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    document.dispatchEvent(new Event('scroll'));
    expect(tip()).toBeNull();
  });

  it('shows on keyboard focus, not on focus from a click', () => {
    const { button } = setup();
    const visible = vi.spyOn(button, 'matches').mockReturnValue(false);
    button.dispatchEvent(new FocusEvent('focus'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    expect(tip()).toBeNull();
    visible.mockReturnValue(true);
    button.dispatchEvent(new FocusEvent('focus'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    expect(tip()).not.toBeNull();
    button.dispatchEvent(new FocusEvent('blur'));
    expect(tip()).toBeNull();
  });

  it('shows on a long press without triggering the button; a tap still works', () => {
    const { fixture, button } = setup();
    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(LONG_PRESS);
    expect(tip()).not.toBeNull();
    const menu = new Event('contextmenu', { cancelable: true });
    button.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    button.dispatchEvent(pointer('pointerup'));
    tap(button);
    expect(fixture.componentInstance.clicks()).toBe(0);
    vi.advanceTimersByTime(2000);
    expect(tip()).toBeNull();

    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(100);
    button.dispatchEvent(pointer('pointerup'));
    tap(button);
    expect(fixture.componentInstance.clicks()).toBe(1);
    expect(tip()).toBeNull();
  });

  it('swallows only the click of the press itself', () => {
    const { fixture, button } = setup();
    const clicks = () => fixture.componentInstance.clicks();
    // The browser cancels the press and sends no click: the next click counts.
    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(LONG_PRESS);
    button.dispatchEvent(pointer('pointercancel'));
    expect(tip()).toBeNull();
    tap(button);
    expect(clicks()).toBe(1);
    // No click right after lifting the finger: a later one counts.
    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(LONG_PRESS);
    button.dispatchEvent(pointer('pointerup'));
    vi.advanceTimersByTime(500);
    tap(button);
    expect(clicks()).toBe(2);
    // The keyboard is never part of a press.
    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(LONG_PRESS);
    button.dispatchEvent(pointer('pointerup'));
    button.click();
    expect(clicks()).toBe(3);
  });

  it('removes the tooltip with the control', () => {
    const { fixture, button } = setup();
    button.dispatchEvent(new MouseEvent('mouseenter'));
    vi.advanceTimersByTime(TOOLTIP_DELAY);
    fixture.destroy();
    expect(tip()).toBeNull();
  });
});

describe('Icon', () => {
  it('draws a decorative outline icon and marks the ones that turn around in RTL', () => {
    const { button } = setup();
    const icon = button.querySelector('app-icon')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.hasAttribute('data-mirrored')).toBe(true);
    const svg = icon.querySelector('svg')!;
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.children.length).toBeGreaterThan(0);
  });
});
