/** Zero-width non-joiner: the Persian half-space (نیم‌فاصله). */
export const ZWNJ = '‌';

/** One key of the standard Persian layout: the character without and with Shift. */
export interface LayoutKey {
  readonly code: string;
  readonly normal: string;
  readonly shift: string;
}

const key = (code: string, normal: string, shift: string): LayoutKey => ({ code, normal, shift });

/**
 * The standard Persian keyboard (ISIRI 9147), row by row, keyed by KeyboardEvent.code so it works
 * whatever layout the operating system has. The digit row gives Persian digits.
 */
export const PERSIAN_ROWS: readonly (readonly LayoutKey[])[] = [
  [
    key('Digit1', '۱', '!'),
    key('Digit2', '۲', '٬'),
    key('Digit3', '۳', '٫'),
    key('Digit4', '۴', '﷼'),
    key('Digit5', '۵', '٪'),
    key('Digit6', '۶', '×'),
    key('Digit7', '۷', '،'),
    key('Digit8', '۸', '*'),
    key('Digit9', '۹', ')'),
    key('Digit0', '۰', '('),
    key('Minus', '-', 'ـ'),
    key('Equal', '=', '+'),
  ],
  [
    key('KeyQ', 'ض', 'ْ'),
    key('KeyW', 'ص', 'ٌ'),
    key('KeyE', 'ث', 'ٍ'),
    key('KeyR', 'ق', 'ً'),
    key('KeyT', 'ف', 'ُ'),
    key('KeyY', 'غ', 'ِ'),
    key('KeyU', 'ع', 'َ'),
    key('KeyI', 'ه', 'ّ'),
    key('KeyO', 'خ', ']'),
    key('KeyP', 'ح', '['),
    key('BracketLeft', 'ج', '}'),
    key('BracketRight', 'چ', '{'),
  ],
  [
    key('KeyA', 'ش', 'ؤ'),
    key('KeyS', 'س', 'ئ'),
    key('KeyD', 'ی', 'ي'),
    key('KeyF', 'ب', 'إ'),
    key('KeyG', 'ل', 'أ'),
    key('KeyH', 'ا', 'آ'),
    key('KeyJ', 'ت', 'ة'),
    key('KeyK', 'ن', '»'),
    key('KeyL', 'م', '«'),
    key('Semicolon', 'ک', ':'),
    key('Quote', 'گ', '؛'),
  ],
  [
    key('KeyZ', 'ظ', 'ك'),
    key('KeyX', 'ط', 'ٓ'),
    key('KeyC', 'ز', 'ژ'),
    key('KeyV', 'ر', 'ٰ'),
    key('KeyB', 'ذ', ZWNJ),
    key('KeyN', 'د', 'ٔ'),
    key('KeyM', 'پ', 'ء'),
    key('Comma', 'و', '>'),
    key('Period', '.', '<'),
    key('Slash', '/', '؟'),
  ],
];

const BY_CODE = new Map(PERSIAN_ROWS.flat().map((k) => [k.code, k]));

/**
 * The Persian character for a physical key, or null when the key is not part of the layout.
 * Shift+Space gives the half-space, as in ISIRI 9147.
 */
export function persianCharFor(code: string, shift: boolean): string | null {
  if (code === 'Space') return shift ? ZWNJ : null;
  const k = BY_CODE.get(code);
  return k ? (shift ? k.shift : k.normal) : null;
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const toPersianDigits = (text: string) =>
  text.replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)]);

export const toLatinDigits = (text: string) =>
  text
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

/** Latin digits become Persian; text without Latin digits gets Latin ones instead. */
export const toggleDigits = (text: string) =>
  /[0-9]/.test(text) ? toPersianDigits(text) : toLatinDigits(text);
