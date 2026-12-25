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
import { Icon } from '../../shared/icon';
import type { EditorWord } from './suggestions.store';

/**
 * The variants of the word at the cursor, like Negar's candidate bar: tap one to put it in place
 * of the word, type a replacement, or keep a marked word as it is. Buttons keep the editor's focus
 * (and the phone keyboard); only the field for a typed word takes it.
 * One Tab stop; the arrow keys move between the buttons in the order they are shown, right to left
 * like the Persian words.
 */
@Component({
  selector: 'app-suggestion-bar',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Arrow keys on the host: the toolbar itself is no Tab stop, its buttons are.
  host: {
    '(keydown)': 'onKeydown($event)',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'swipe = null',
  },
  template: `
    @if (editing()) {
      <form
        class="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/95 p-1.5 shadow-sm"
        [attr.dir]="i18n.dir()"
        (submit)="$event.preventDefault(); apply(field.value)"
      >
        <input
          #field
          class="min-w-0 flex-1 rounded-lg border border-amber-300 bg-surface px-2 py-1 text-base"
          dir="rtl"
          lang="fa"
          autocomplete="off"
          spellcheck="false"
          [attr.aria-label]="t().suggestions.editLabel(word().text)"
          [value]="word().text"
          (keydown.escape)="onEscape($event)"
        />
        <button type="submit" class="btn-primary shrink-0 px-3 py-1 text-sm">
          {{ t().suggestions.editApply }}
        </button>
        <button
          type="button"
          class="shrink-0 px-2 text-sm text-amber-900 underline underline-offset-4"
          (click)="cancel()"
        >
          {{ t().suggestions.editCancel }}
        </button>
      </form>
    } @else {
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
        @if (playable()) {
          <button
            type="button"
            class="kbd-key shrink-0 px-2 text-amber-900"
            [attr.tabindex]="focusIndex() === 0 ? 0 : -1"
            [attr.aria-label]="t().suggestions.listen(word().text)"
            [title]="t().suggestions.listen(word().text)"
            (mousedown)="$event.preventDefault()"
            (focus)="focusIndex.set(0)"
            (click)="played.emit()"
          >
            <app-icon name="listen" [size]="18" />
          </button>
        }
        @for (option of word().options; track option; let i = $index) {
          <button
            type="button"
            class="kbd-key shrink-0 gap-1 px-3"
            lang="fa"
            [attr.tabindex]="first() + i === focusIndex() ? 0 : -1"
            [attr.aria-label]="t().suggestions.pick(option)"
            (mousedown)="$event.preventDefault()"
            (focus)="focusIndex.set(first() + i)"
            (click)="picked.emit(option)"
          >
            @if (i < 9) {
              <span class="text-xs text-slate-400" aria-hidden="true">{{
                i18n.number(i + 1)
              }}</span>
            }
            {{ option }}
          </button>
        } @empty {
          <span
            class="shrink-0 px-1 text-sm text-slate-500"
            [attr.dir]="i18n.dir()"
            role="status"
            >{{ searching() ? t().suggestions.loading : t().suggestions.noSuggestion }}</span
          >
        }
        <button
          type="button"
          class="shrink-0 px-2 text-sm text-amber-900 underline underline-offset-4"
          [attr.dir]="i18n.dir()"
          [attr.tabindex]="focusIndex() === first() + word().options.length ? 0 : -1"
          [attr.aria-label]="t().suggestions.editLabel(word().text)"
          (mousedown)="$event.preventDefault()"
          (focus)="focusIndex.set(first() + word().options.length)"
          (click)="editing.set(true)"
        >
          {{ t().suggestions.edit }}
        </button>
        @if (word().kind) {
          <button
            type="button"
            class="shrink-0 px-2 text-sm text-amber-900 underline underline-offset-4"
            [attr.dir]="i18n.dir()"
            [attr.tabindex]="focusIndex() === first() + word().options.length + 1 ? 0 : -1"
            [attr.aria-label]="t().suggestions.keepLabel(word().text)"
            (mousedown)="$event.preventDefault()"
            (focus)="focusIndex.set(first() + word().options.length + 1)"
            (click)="kept.emit()"
          >
            {{ t().suggestions.keep }}
          </button>
        }
      </div>
    }
  `,
})
export class SuggestionBar {
  readonly word = input.required<EditorWord>();
  /** More spellings for the word are being searched. */
  readonly searching = input(false);
  /** What was said for the word can be played. */
  readonly playable = input(false);
  readonly played = output<void>();
  /** A variant tapped, or a word typed in its place. */
  readonly picked = output<string>();
  readonly kept = output<void>();
  /** The field closed without a new word: the editor takes the focus back. */
  readonly cancelled = output<void>();
  /** A swipe across the bar on a touch screen: on to the next or back to the previous word. */
  readonly swiped = output<1 | -1>();
  protected swipe: { x: number; y: number; scroll: number } | null = null;
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  /** The button that takes the Tab stop. */
  protected readonly focusIndex = signal(0);
  /** Position of the first variant among the buttons. */
  protected readonly first = computed(() => (this.playable() ? 1 : 0));
  /** The field for a typed replacement is open. */
  protected readonly editing = signal(false);
  private readonly bar = viewChild<ElementRef<HTMLElement>>('bar');
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  /** Which word the bar is for: more variants arriving for it are no other word. */
  private readonly place = computed(() => `${this.word().start} ${this.word().text}`);
  /** The variants are wider than the bar, which then scrolls sideways. */
  protected readonly overflows = signal(false);
  protected readonly reason = computed(() => {
    const w = this.word();
    const reasons = this.t().suggestions.reasons;
    if (w.kind === 'gap') return reasons.gap;
    if (w.corrected) return w.reasons.includes('learned') ? reasons.learned : reasons.corrected;
    if (!w.kind) return reasons.word;
    return reasons[w.reasons[w.reasons.length - 1] ?? 'homophone'];
  });

  constructor() {
    // Measured after rendering another word (its variants decide the width).
    afterRenderEffect(() => {
      this.word();
      const el = this.bar()?.nativeElement;
      if (el) this.overflows.set(el.scrollWidth > el.clientWidth + 1);
    });
    // Another word: start again at its first variant, without the field.
    effect(() => {
      this.place();
      this.editing.set(false);
    });
    effect(() => {
      this.place();
      this.focusIndex.set(this.first());
    });
    // The field opens with the word selected, ready to be typed over.
    afterRenderEffect(() => {
      const field = this.field()?.nativeElement;
      if (field && this.editing() && document.activeElement !== field) {
        field.focus();
        field.select();
      }
    });
  }

  protected apply(value: string): void {
    const word = value.trim();
    this.editing.set(false);
    if (word && word !== this.word().text) this.picked.emit(word);
    else this.cancelled.emit();
  }

  /** Esc closes the field, unless an input method uses it to drop its candidates. */
  protected onEscape(event: Event): void {
    if ((event as KeyboardEvent).isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    this.cancel();
  }

  protected cancel(): void {
    this.editing.set(false);
    this.cancelled.emit();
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
