import {
  ChangeDetectionStrategy,
  Component,
  afterRenderEffect,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { EditorWord } from './suggestions.store';

/**
 * The variants of the word at the cursor, like Negar's candidate bar: tap one to put it in place
 * of the word, or keep the word as it is. Buttons keep the editor's focus (and the phone keyboard).
 * One Tab stop; the arrow keys move between the buttons in the order they are shown, right to left
 * like the Persian words.
 */
@Component({
  selector: 'app-suggestion-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Arrow keys on the host: the toolbar itself is no Tab stop, its buttons are.
  host: {
    '(keydown)': 'onKeydown($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'swipe = null',
  },
  template: `
    <!--
      Variants that fit: sideways swipes are ours (touch-pan-y), not the browser's. Variants that
      overflow scroll natively; the reason label then stays the place to swipe.
    -->
    <div
      #bar
      class="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] rounded-xl border border-amber-200 bg-amber-50/95 p-1.5 shadow-sm"
      [class.touch-pan-y]="!overflows()"
      [class.touch-pan-x]="overflows()"
      role="toolbar"
      dir="rtl"
      aria-orientation="horizontal"
      [attr.aria-label]="t().suggestions.bar(word().text)"
    >
      <span
        class="shrink-0 touch-pan-y self-stretch px-1 text-xs leading-8 text-amber-900"
        data-swipe
        [attr.dir]="i18n.dir()"
        >{{ reason() }}</span
      >
      @for (option of word().options; track option; let i = $index) {
        <button
          type="button"
          class="kbd-key shrink-0 gap-1 px-3"
          lang="fa"
          [attr.tabindex]="i === focusIndex() ? 0 : -1"
          [attr.aria-label]="t().suggestions.pick(option)"
          (mousedown)="$event.preventDefault()"
          (focus)="focusIndex.set(i)"
          (click)="picked.emit(option)"
        >
          @if (i < 9) {
            <span class="text-xs text-slate-400" aria-hidden="true">{{ i18n.number(i + 1) }}</span>
          }
          {{ option }}
        </button>
      }
      <button
        type="button"
        class="shrink-0 px-2 text-sm text-amber-900 underline underline-offset-4"
        [attr.dir]="i18n.dir()"
        [attr.tabindex]="focusIndex() === word().options.length ? 0 : -1"
        [attr.aria-label]="t().suggestions.keepLabel(word().text)"
        (mousedown)="$event.preventDefault()"
        (focus)="focusIndex.set(word().options.length)"
        (click)="kept.emit()"
      >
        {{ t().suggestions.keep }}
      </button>
    </div>
  `,
})
export class SuggestionBar {
  readonly word = input.required<EditorWord>();
  readonly picked = output<string>();
  readonly kept = output<void>();
  /** A swipe across the bar on a touch screen: on to the next or back to the previous word. */
  readonly swiped = output<1 | -1>();
  protected swipe: { x: number; y: number; scroll: number } | null = null;
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  /** The button that takes the Tab stop. */
  protected readonly focusIndex = signal(0);
  private readonly bar = viewChild.required<ElementRef<HTMLElement>>('bar');
  /** The variants are wider than the bar, which then scrolls sideways. */
  protected readonly overflows = signal(false);
  protected readonly reason = computed(() => {
    const w = this.word();
    const reasons = this.t().suggestions.reasons;
    if (w.corrected) return w.reasons.includes('learned') ? reasons.learned : reasons.corrected;
    return reasons[w.reasons[w.reasons.length - 1] ?? 'homophone'];
  });

  constructor() {
    // Measured after rendering another word (its variants decide the width).
    afterRenderEffect(() => {
      this.word();
      const el = this.bar().nativeElement;
      this.overflows.set(el.scrollWidth > el.clientWidth + 1);
    });
    // Another word: start again at its first variant.
    effect(() => {
      this.word();
      this.focusIndex.set(0);
    });
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.pointerType !== 'touch') return;
    const bar = (event.currentTarget as HTMLElement).firstElementChild as HTMLElement;
    this.swipe = { x: event.clientX, y: event.clientY, scroll: bar.scrollLeft };
  }

  /**
   * A clear sideways swipe that did not scroll the bar (its variants fit, or it was at its end).
   * The words run right to left, so a swipe to the left goes on to the next one.
   */
  protected onPointerUp(event: PointerEvent): void {
    const start = this.swipe;
    this.swipe = null;
    if (!start) return;
    const bar = (event.currentTarget as HTMLElement).firstElementChild as HTMLElement;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dy) > 40 || bar.scrollLeft !== start.scroll) return;
    this.swiped.emit(dx < 0 ? 1 : -1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll('button'));
    const i = buttons.indexOf(event.target as HTMLButtonElement);
    if (i < 0) return;
    const n = buttons.length;
    // Shown right to left: ArrowLeft goes to the next button.
    const moves: Record<string, number> = {
      ArrowLeft: i + 1,
      ArrowRight: i - 1,
      Home: 0,
      End: n - 1,
    };
    const target = moves[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const j = (target + n) % n;
    this.focusIndex.set(j);
    buttons[j].focus();
  }
}
