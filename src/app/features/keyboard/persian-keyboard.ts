import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import type { Messages } from '../../core/i18n/fa';
import { KeyboardSettings } from './keyboard-settings';
import {
  PERSIAN_ROWS,
  toLatinDigits,
  toPersianDigits,
  ZWNJ,
  type LayoutKey,
} from './persian-layout';
import { backspaceIn, typeInto } from './text-editing';

/** Keys whose character is invisible or ambiguous get a spoken name in the interface language. */
const KEY_NAMES: Readonly<Record<string, keyof Messages['keyboard']['keys'] | 'halfSpace'>> = {
  [ZWNJ]: 'halfSpace',
  'ْ': 'sukun',
  'ٌ': 'dammatan',
  'ٍ': 'kasratan',
  'ً': 'fathatan',
  'ُ': 'damma',
  'ِ': 'kasra',
  'َ': 'fatha',
  'ّ': 'shadda',
  'ٓ': 'madda',
  'ٰ': 'superscriptAlef',
  'ٔ': 'hamzaAbove',
  ـ: 'tatweel',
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
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly dir = this.i18n.dir;

  protected readonly shift = signal(false);
  protected readonly latinDigits = signal(false);
  protected readonly zwnj = ZWNJ;

  protected readonly rows = computed(() => {
    const shift = this.shift();
    const latin = this.latinDigits();
    const names = this.t().keyboard;
    const nameOf = (char: string) => {
      const key = KEY_NAMES[char];
      if (!key) return char;
      return key === 'halfSpace' ? names.halfSpace : names.keys[key];
    };
    return PERSIAN_ROWS.map((row) =>
      row.map((k) => {
        const char = this.charOf(k, shift, latin);
        return {
          code: k.code,
          char,
          label: char === ZWNJ ? '‌|' : char,
          name: nameOf(char),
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
