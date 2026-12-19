import { Directive, DOCUMENT, ElementRef, inject, input, OnDestroy } from '@angular/core';

/** How long the pointer rests on a control before its tooltip shows (ms). */
export const TOOLTIP_DELAY = 400;
/** How long a finger presses a control before its tooltip shows (ms). */
export const LONG_PRESS = 500;
/** How long a tooltip from a long press stays after the finger lifts (ms). */
const TOUCH_LINGER = 1500;
/** How long after lifting the finger the click of a long press may still arrive (ms). */
const CLICK_AFTER_PRESS = 400;
const GAP = 8;
const MARGIN = 8;

/**
 * Names a control and shows the name as a tooltip: on hover and keyboard focus after a short delay,
 * and on touch screens on a long press (the tap itself still works). Escape, leaving, blur and
 * scrolling hide it. The name is the control's `aria-label`, so screen readers read it once; the
 * tooltip itself is hidden from them. With `tooltipLabel` the name is that instead (for a tooltip
 * that adds a hint to a control with visible text).
 */
@Directive({
  selector: '[appTooltip]',
  host: {
    '[attr.aria-label]': 'tooltipLabel() ?? appTooltip()',
    '(mouseenter)': 'schedule(delay)',
    '(mouseleave)': 'hide()',
    '(focus)': 'onFocus()',
    '(blur)': 'hide()',
    '(click)': 'onClick()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel()',
    '(contextmenu)': 'onContextMenu($event)',
  },
})
export class Tooltip implements OnDestroy {
  readonly appTooltip = input.required<string>();
  readonly tooltipLabel = input<string | null>(null);
  protected readonly delay = TOOLTIP_DELAY;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private tip: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private shownByPress = false;
  protected pressing = false;
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.hide();
  };
  private readonly onScroll = () => this.hide();

  protected onFocus(): void {
    // Only keyboard focus: a mouse click or a tap focuses too, and needs no tooltip.
    if (this.host.matches(':focus-visible')) this.schedule(TOOLTIP_DELAY);
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'touch') return;
    this.shownByPress = false;
    this.pressing = true;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.shownByPress = true;
      this.show();
    }, LONG_PRESS);
  }

  protected onPointerCancel(): void {
    this.pressing = false;
    this.shownByPress = false;
    this.hide();
  }

  protected onPointerUp(event: PointerEvent): void {
    if (event.pointerType !== 'touch') return;
    this.pressing = false;
    // The click of this press follows right away; a later click is the user's again.
    if (this.shownByPress) setTimeout(() => (this.shownByPress = false), CLICK_AFTER_PRESS);
    clearTimeout(this.timer);
    if (this.tip) this.timer = setTimeout(() => this.hide(), TOUCH_LINGER);
  }

  protected onClick(): void {
    this.hide();
  }

  /**
   * A long press shows the name; it does not also trigger the button. Caught on the document while
   * capturing, before any click handler of the control runs.
   */
  private readonly swallowClick = (event: MouseEvent) => {
    // detail 0: activated by the keyboard, never part of a press.
    if (!this.shownByPress || event.detail === 0 || !this.host.contains(event.target as Node)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    this.shownByPress = false;
  };

  constructor() {
    this.document.addEventListener('click', this.swallowClick, true);
  }

  protected onContextMenu(event: Event): void {
    // Android opens a context menu on a long press; the tooltip takes its place.
    if (this.pressing || this.shownByPress) event.preventDefault();
  }

  protected schedule(delay: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.show(), delay);
  }

  show(): void {
    clearTimeout(this.timer);
    const text = this.appTooltip();
    if (!text) return;
    if (!this.tip) {
      this.tip = this.document.createElement('div');
      this.tip.className = 'tooltip';
      this.tip.setAttribute('aria-hidden', 'true');
      // Inside an open modal dialog: the dialog is in the top layer, above anything in the body.
      (this.host.closest('dialog[open]') ?? this.document.body).appendChild(this.tip);
      this.document.addEventListener('keydown', this.onKey, true);
      this.document.addEventListener('scroll', this.onScroll, true);
    }
    const dir = this.host.closest('[dir]')?.getAttribute('dir') ?? this.document.dir;
    this.tip.dir = dir || 'auto';
    this.tip.lang = this.host.closest('[lang]')?.getAttribute('lang') ?? '';
    this.tip.textContent = text;
    this.place(this.tip);
  }

  hide(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.tip) return;
    this.tip.remove();
    this.tip = null;
    this.document.removeEventListener('keydown', this.onKey, true);
    this.document.removeEventListener('scroll', this.onScroll, true);
  }

  ngOnDestroy(): void {
    this.document.removeEventListener('click', this.swallowClick, true);
    this.hide();
  }

  /** Above the control, or below when there is no room; always inside the viewport. */
  private place(tip: HTMLElement): void {
    const box = this.host.getBoundingClientRect();
    const view = this.document.documentElement;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const above = box.top - GAP - height;
    const top = above >= MARGIN ? above : box.bottom + GAP;
    const centre = box.left + box.width / 2 - width / 2;
    const left = Math.min(Math.max(centre, MARGIN), view.clientWidth - width - MARGIN);
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(Math.max(left, MARGIN))}px`;
  }
}
