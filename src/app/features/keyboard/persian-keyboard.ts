import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { KeyboardSettings } from './keyboard-settings';
import {
  PERSIAN_ROWS,
  toLatinDigits,
  toPersianDigits,
  ZWNJ,
  type LayoutKey,
} from './persian-layout';
import { backspaceIn, typeInto } from './text-editing';

/** Accessible names for keys whose character is invisible or ambiguous. */
const KEY_NAMES: Readonly<Record<string, string>> = {
  [ZWNJ]: 'نیم‌فاصله',
  'ْ': 'سکون',
  'ٌ': 'تنوین ضم',
  'ٍ': 'تنوین کسر',
  'ً': 'تنوین فتح',
  'ُ': 'ضمه',
  'ِ': 'کسره',
  'َ': 'فتحه',
  'ّ': 'تشدید',
  'ٓ': 'مد',
  'ٰ': 'الف کوچک',
  'ٔ': 'همزهٔ بالا',
  ـ: 'کشیده',
};

/**
 * Full on-screen keyboard with the standard Persian layout (ISIRI 9147), for desktops without a
 * Persian layout. Keys type into the target field at its cursor; the field keeps the focus.
 */
@Component({
  selector: 'app-persian-keyboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './persian-keyboard.html',
})
export class PersianKeyboard {
  readonly target = input.required<HTMLTextAreaElement>();
  protected readonly settings = inject(KeyboardSettings);

  protected readonly shift = signal(false);
  protected readonly latinDigits = signal(false);
  protected readonly zwnj = ZWNJ;

  protected readonly rows = computed(() => {
    const shift = this.shift();
    const latin = this.latinDigits();
    return PERSIAN_ROWS.map((row) =>
      row.map((k) => {
        const char = this.charOf(k, shift, latin);
        return {
          code: k.code,
          char,
          label: char === ZWNJ ? '‌|' : char,
          name: KEY_NAMES[char] ?? char,
        };
      }),
    );
  });

  /** Keeps the focus (and the cursor) in the text field when a key is pressed. */
  protected keepFocus(event: Event) {
    event.preventDefault();
  }

  protected type(char: string) {
    typeInto(this.target(), char);
    this.shift.set(false);
  }

  protected backspace() {
    backspaceIn(this.target());
  }

  private charOf(k: LayoutKey, shift: boolean, latin: boolean) {
    const char = shift ? k.shift : k.normal;
    return latin ? toLatinDigits(char) : toPersianDigits(char);
  }
}
