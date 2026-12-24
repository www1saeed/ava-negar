import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { Messages } from '../../core/i18n/fa';
import { I18n } from '../../core/i18n/i18n';
import { toggleDigits, ZWNJ } from './persian-layout';
import { transformSelection, typeInto } from './text-editing';

/**
 * One row of characters that phone keyboards hide or make awkward, shown above the system keyboard
 * while the editor has the focus. Tapping a key keeps the system keyboard open.
 */
@Component({
  selector: 'app-character-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="sticky bottom-[env(safe-area-inset-bottom)] z-10 flex gap-1 overflow-x-auto [scrollbar-width:none] rounded-xl border border-slate-200 bg-surface/95 p-1 shadow-md backdrop-blur"
      role="toolbar"
      dir="rtl"
      [attr.aria-label]="t().keyboard.bar"
    >
      @for (key of keys; track key.char) {
        <button
          type="button"
          class="kbd-key min-w-10 shrink-0"
          [class]="key.char === zwnj ? 'bg-amber-100 px-3 font-bold text-amber-900' : ''"
          [attr.aria-label]="key.name(t())"
          (mousedown)="$event.preventDefault()"
          (click)="type(key.char)"
        >
          {{ key.char === zwnj ? t().keyboard.halfSpace : key.label }}
        </button>
      }
      <button
        type="button"
        class="kbd-key shrink-0 px-3"
        [attr.aria-label]="t().keyboard.convertDigits"
        (mousedown)="$event.preventDefault()"
        (click)="toggleDigits()"
      >
        ۱۲۳⇄123
      </button>
    </div>
  `,
})
export class CharacterBar {
  readonly target = input.required<HTMLTextAreaElement>();
  protected readonly zwnj = ZWNJ;
  protected readonly t = inject(I18n).t;
  protected readonly keys = [
    { char: ZWNJ, label: 'نیم‌فاصله', name: (t: Messages) => t.keyboard.halfSpace },
    { char: '«', label: '«', name: (t: Messages) => t.keyboard.keys.openQuote },
    { char: '»', label: '»', name: (t: Messages) => t.keyboard.keys.closeQuote },
    { char: '؟', label: '؟', name: (t: Messages) => t.keyboard.keys.question },
    { char: '،', label: '،', name: (t: Messages) => t.keyboard.keys.comma },
    { char: '؛', label: '؛', name: (t: Messages) => t.keyboard.keys.semicolon },
    { char: 'ـ', label: 'ـ', name: (t: Messages) => t.keyboard.keys.tatweel },
  ] as const;

  protected type(char: string) {
    typeInto(this.target(), char);
  }

  protected toggleDigits() {
    transformSelection(this.target(), toggleDigits);
  }
}
