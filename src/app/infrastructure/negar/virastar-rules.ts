/**
 * Virastar rules that Negar does not cover yet. Negar converts Finglish to Persian;
 * ASR output is already in Persian script and mostly needs half-spaces, punctuation
 * and spacing fixes. Every rule is a pure function and idempotent.
 */
import { mapPunctuation, ZWNJ } from './vendor/orthography';

/** Persian letters (Arabic block letters used in Persian plus پ چ ژ گ ک ی). */
const L = '[\\u0621-\\u063A\\u0641-\\u064A\\u067E\\u0686\\u0698\\u06A9\\u06AF\\u06CC]';
/** End of a word: end of text, whitespace or punctuation. */
const END = '(?=$|[\\s،؛؟.!:,;?)»\\]])';

const HA_SUFFIXES = ['هایشان', 'هایتان', 'هایمان', 'هایش', 'هایت', 'هایم', 'هایی', 'های', 'ها'];
const COMPARATIVE_SUFFIXES = ['ترین', 'تری', 'تر'];
const AFTER_HE_SUFFIXES = ['ایم', 'اید', 'اند', 'ام', 'ای', 'ی'];

const PREFIX_MI = new RegExp(`(^|[\\s(«])(ن?می)\\s+(?=${L})`, 'gu');
const SUFFIX_HA = new RegExp(`(${L})\\s+(${HA_SUFFIXES.join('|')})${END}`, 'gu');
const SUFFIX_TAR = new RegExp(`(${L})\\s+(${COMPARATIVE_SUFFIXES.join('|')})${END}`, 'gu');
const SUFFIX_AFTER_HE = new RegExp(`(${L}ه)\\s+(${AFTER_HE_SUFFIXES.join('|')})${END}`, 'gu');

/** «می رود» → «می‌رود», «کتاب ها» → «کتاب‌ها», «بزرگ تر» → «بزرگ‌تر», «خسته ام» → «خسته‌ام». */
export function insertHalfSpaces(text: string): string {
  return text
    .replace(PREFIX_MI, `$1$2${ZWNJ}`)
    .replace(SUFFIX_HA, `$1${ZWNJ}$2`)
    .replace(SUFFIX_TAR, `$1${ZWNJ}$2`)
    .replace(SUFFIX_AFTER_HE, `$1${ZWNJ}$2`);
}

const PERSIAN_CONTEXT = new RegExp(`(${L}|[۰-۹])(\\s*)([,;?%])`, 'gu');

/**
 * Latin , ; ? % → ، ؛ ؟ ٪ when they follow Persian text, so Latin snippets stay intact.
 * Then: no space before punctuation, one space after it before a Persian letter.
 */
export function fixPunctuation(text: string): string {
  return text
    .replace(
      PERSIAN_CONTEXT,
      (_m, before: string, _space: string, p: string) => before + mapPunctuation(p),
    )
    .replace(/[ \t]+([،؛؟!:.٪)»])/gu, '$1')
    .replace(new RegExp(`([،؛؟!:])(?=${L}|[۰-۹«(])`, 'gu'), '$1 ')
    .replace(new RegExp(`(${L})\\.(?=${L})`, 'gu'), '$1. ')
    .replace(/([«(])[ \t]+/gu, '$1');
}

/** Collapse runs of spaces/tabs, trim every line, at most one empty line in a row. */
export function fixSpacing(text: string): string {
  return text
    .replace(/[ \t\u00A0]+/gu, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
}
