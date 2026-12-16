/**
 * Vendored from Negar (https://github.com/www1saeed/negar), src/engine/orthography.ts, v1.2.0, MIT.
 * Kept byte-identical apart from this header so it can be swapped for the published package
 * (see issue #12). Do not edit here: change it upstream.
 */
/** Persian orthography normalization. */

export const ZWNJ = '‌';

/** Letters that do not join to the next letter. */
export const NON_JOINING = new Set(['ا', 'آ', 'أ', 'إ', 'د', 'ذ', 'ر', 'ز', 'ژ', 'و', 'ؤ', 'ة']);

const CHAR_MAP: Record<string, string> = {
  ي: 'ی', // Arabic Yeh
  ى: 'ی', // Alef Maqsura
  ك: 'ک', // Arabic Kaf
  ة: 'ه', // Teh Marbuta → He in Persian
  '٠': '۰',
  '١': '۱',
  '٢': '۲',
  '٣': '۳',
  '٤': '۴',
  '٥': '۵',
  '٦': '۶',
  '٧': '۷',
  '٨': '۸',
  '٩': '۹',
};

/**
 * Replace Arabic characters with their Persian equivalents.
 * Preserve the string length so caret offsets stay valid.
 */
export function normalizeChars(text: string): string {
  return text.replace(/[يىكة٠-٩]/g, (c) => CHAR_MAP[c] ?? c);
}

/**
 * Collapse repeated ZWNJs and remove them at word boundaries
 * or after non-joining letters.
 */
export function cleanZwnj(text: string): string {
  let s = text.replace(/‌{2,}/g, ZWNJ);
  s = s.replace(/‌(?=\s|$)/g, '').replace(/(^|\s)‌/g, '$1');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === ZWNJ && i > 0 && NON_JOINING.has(s[i - 1])) continue;
    out += c;
  }
  return out;
}

/** Normalize text for storage or copying. */
export function normalizePersian(text: string): string {
  return cleanZwnj(normalizeChars(text));
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function toPersianDigits(num: string): string {
  return num
    .replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)])
    .replace(/(?<=[۰-۹])\.(?=[۰-۹])/g, '٫') // Decimal separator.
    .replace(/(?<=[۰-۹]),(?=[۰-۹]{3})/g, '٬'); // Thousands separator.
}

export const PUNCT_MAP: Record<string, string> = {
  ',': '،',
  ';': '؛',
  '?': '؟',
  '%': '٪',
};

export function mapPunctuation(p: string): string {
  return PUNCT_MAP[p] ?? p;
}
