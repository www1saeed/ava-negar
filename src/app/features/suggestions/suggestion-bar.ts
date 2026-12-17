import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { EditorWord } from './suggestions.store';

/**
 * The variants of the word at the cursor, like Negar's candidate bar: tap one to put it in place
 * of the word, or keep the word as it is. Buttons keep the editor's focus (and the phone keyboard).
 */
@Component({
  selector: 'app-suggestion-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] rounded-xl border border-amber-200 bg-amber-50/95 p-1.5 shadow-sm"
      role="toolbar"
      [attr.aria-label]="t().suggestions.bar(word().text)"
      [attr.dir]="i18n.dir()"
    >
      <span class="shrink-0 px-1 text-xs text-amber-900">{{ reason() }}</span>
      <div class="flex gap-1.5" dir="rtl" lang="fa">
        @for (option of word().options; track option; let i = $index) {
          <button
            type="button"
            class="kbd-key shrink-0 gap-1 px-3"
            [attr.aria-label]="t().suggestions.pick(option)"
            (mousedown)="$event.preventDefault()"
            (click)="picked.emit(option)"
          >
            @if (i < 9) {
              <span class="text-xs text-slate-400" aria-hidden="true">{{
                i18n.number(i + 1)
              }}</span>
            }
            {{ option }}
          </button>
        }
      </div>
      <button
        type="button"
        class="shrink-0 px-2 text-sm text-amber-900 underline underline-offset-4"
        [attr.aria-label]="t().suggestions.keepLabel(word().text)"
        (mousedown)="$event.preventDefault()"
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
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly reason = computed(() => {
    const w = this.word();
    const reasons = this.t().suggestions.reasons;
    if (w.corrected) return reasons.corrected;
    return reasons[w.reasons[w.reasons.length - 1] ?? 'homophone'];
  });
}
