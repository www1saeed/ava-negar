import { GAP_SLOT } from './speech-to-text-engine';

/** A number in words and how it reads in digits (offsets into the text, end exclusive). */
export interface NumberInWords {
  readonly start: number;
  readonly end: number;
  readonly digits: string;
}

const list = (words: string, first: number, step = 1) =>
  words
    .split(' ')
    .flatMap((names, i) => names.split('/').map((n) => [n, first + i * step] as const));

const UNITS = new Map(list('یک دو سه چهار/چار پنج شش/شیش هفت هشت نه', 1));
const TEENS = new Map(
  list(
    'ده یازده دوازده سیزده چهارده/چارده پانزده/پونزده شانزده/شونزده هفده/هیفده هجده/هیجده نوزده',
    10,
  ),
);
const TENS = new Map(list('بیست سی چهل پنجاه شصت هفتاد هشتاد نود', 20, 10));
const HUNDREDS = new Map(
  list('صد/یکصد دویست سیصد چهارصد/چارصد پانصد/پونصد ششصد/شیشصد هفتصد هشتصد نهصد', 100, 100),
);
const SCALES = new Map([
  ['هزار', 1e3],
  ['میلیون', 1e6],
  ['ملیون', 1e6],
  ['میلیارد', 1e9],
  ['ملیارد', 1e9],
]);
const ORDINALS = new Map([
  ...list('یکم دوم سوم چهارم پنجم ششم هفتم هشتم نهم', 1),
  ...list('دهم یازدهم دوازدهم سیزدهم چهاردهم پانزدهم شانزدهم هفدهم هجدهم/هیجدهم نوزدهم', 10),
  ...list('بیستم سیم چهلم پنجاهم شصتم هفتادم هشتادم نودم', 20, 10),
]);
const MONTHS = new Set(
  (
    'فروردین اردیبهشت خرداد تیر مرداد امرداد شهریور مهر آبان آذر دی بهمن اسفند ' +
    'ژانویه فوریه مارس آوریل مه ژوئن ژوئیه جولای اوت آگوست سپتامبر اکتبر نوامبر دسامبر ' +
    'محرم صفر رجب شعبان رمضان شوال'
  ).split(' '),
);
/** "Two hundredths", "and a half", "and some": more than the number in front of them. */
const FRACTIONS = new Set(['صدم', 'هزارم', 'میلیونم']);
const OPEN_ENDED = new Set('نیم ربع اندی خرده خورده خرده\u200cای خورده\u200cای چند'.split(' '));
/** Names that are written in words: Si-o-se-pol, the seventy-two nations. */
const FIXED: readonly (readonly [number, string])[] = [
  [33, 'پل'],
  [72, 'ملت'],
];
/** "A thousand and one" nights, reasons, problems: countless. */
const COUNTLESS = 1001;
const AND = 'و';
const RANGE = new Set(['تا', 'الی', 'یا']);

const isNumber = (word: string | undefined) =>
  !!word &&
  (UNITS.has(word) ||
    TEENS.has(word) ||
    TENS.has(word) ||
    HUNDREDS.has(word) ||
    SCALES.has(word) ||
    ORDINALS.has(word) ||
    FRACTIONS.has(word));

/** A number word or a gap, which often is one. */
const mayBeNumber = (word: string | undefined) => word === GAP_SLOT || isNumber(word);
/** The same for the word after a number (بیست‌وچهار) and the one before it: پنج‌شنبه is none. */
const startsAsNumber = (word: string | undefined) => mayBeNumber(word?.split('\u200c')[0]);
const endsAsNumber = (word: string | undefined) => mayBeNumber(word?.split('\u200c').at(-1));

/** The space between these words is inside a number: هزار و|نهصد. */
export const insideNumber = (before: string, after: string) =>
  (isNumber(before) && (after === AND || isNumber(after))) || (before === AND && isNumber(after));

interface Token {
  readonly word: string;
  readonly start: number;
  readonly end: number;
  /** Something other than a space stands before it. */
  readonly apart: boolean;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(new RegExp(`${GAP_SLOT}|[\\p{L}\\p{M}\\p{N}\\u200c]+`, 'gu'))) {
    const apart = !/^[ \t]*$/.test(text.slice(last, m.index));
    last = m.index + m[0].length;
    // The cleanup may join number words with a half-space: سی‌و‌سه, سی‌ام.
    const parts = m[0].split('\u200c');
    const joined = parts.length > 1 && parts.every((p) => isNumber(p) || p === AND || p === 'ام');
    let at = m.index;
    (joined ? parts : [m[0]]).forEach((word, i) => {
      tokens.push({ word, start: at, end: at + word.length, apart: i === 0 && apart });
      at += word.length + 1;
    });
  }
  return tokens;
}

interface Parsed {
  /** Coefficient of each scale, largest first: [3, 1e6], [500, 1e3]. */
  readonly parts: readonly (readonly [number, number])[];
  readonly value: number;
  /** Number words, without و. */
  readonly words: number;
  readonly ordinal: boolean;
  /** The token after it. */
  readonly next: number;
}

/** The longest number that starts at token `from`. */
function parse(tokens: readonly Token[], from: number): Parsed | null {
  const parts: [number, number][] = [];
  let at = from;
  let next = from;
  let words = 0;
  let ordinal = false;
  let scaleLimit = Infinity;
  const word = (i: number) => (i === from || !tokens[i]?.apart ? tokens[i]?.word : undefined);

  while (!ordinal && scaleLimit > 1) {
    // Up to 999: hundreds, tens and units, each smaller than the one before.
    let group = 0;
    let read = 0;
    let limit = 1000;
    let i = at;
    for (;;) {
      const w = word(i) ?? '';
      const isOrdinal = ORDINALS.has(w);
      const n =
        UNITS.get(w) ?? TEENS.get(w) ?? TENS.get(w) ?? HUNDREDS.get(w) ?? ORDINALS.get(w) ?? 0;
      if (!n || n >= limit) break;
      group += n;
      read++;
      i++;
      at = i;
      ordinal = isOrdinal;
      // After hundreds anything below 100, after tens a unit, after a teen or a unit nothing.
      limit = n >= 100 ? 100 : n >= 20 ? 10 : 0;
      if (ordinal || !limit || word(i) !== AND) break;
      i++;
    }
    const scale = ordinal ? 1 : (SCALES.get(word(at) ?? '') ?? 1);
    if (scale > 1 && scale < scaleLimit) {
      parts.push([read ? group : 1, scale]);
      read++;
      at++;
    } else if (read) {
      parts.push([group, 1]);
    } else {
      break;
    }
    words += read;
    next = at;
    scaleLimit = scale < scaleLimit ? scale : 1;
    if (word(at) !== AND) break;
    at++;
  }
  if (!parts.length) return null;
  if (!ordinal && word(next) === 'ام') {
    ordinal = true;
    next++;
  }
  return { parts, value: parts.reduce((sum, [n, s]) => sum + n * s, 0), words, ordinal, next };
}

const digits = (n: number) => String(n).replace(/\d/g, (d) => String.fromCharCode(0x06f0 + +d));

/** Round thousands from ten thousand on keep the word: ۴۰ هزار, but ۲۰۰۰, which may be a year. */
const small = (n: number) =>
  n >= 10_000 && n % 1000 === 0 ? `${digits(n / 1000)} هزار` : digits(n);

/** Millions stay in words, as is usual: ۳ میلیون و ۵۰۰ هزار. */
function large(parts: Parsed['parts']): string {
  const rest = parts.filter(([, s]) => s < 1e6).reduce((sum, [n, s]) => sum + n * s, 0);
  const shown = parts
    .filter(([, s]) => s >= 1e6)
    .map(([n, s]) => `${digits(n)} ${s === 1e9 ? 'میلیارد' : 'میلیون'}`);
  if (rest) shown.push(small(rest));
  return shown.join(` ${AND} `);
}

/** How a complete number reads in digits; null where the words are better. */
function inDigits({ parts, value, words, ordinal }: Parsed, after: string | undefined) {
  if (ordinal) {
    const month = after && MONTHS.has(after.replace(/\u200c?ماه$/u, ''));
    if (month && value <= 31) return digits(value);
    return words > 1 ? `${digits(value)}\u200cام` : null;
  }
  if (after === 'درصد') return value < 1e6 ? small(value) : null;
  if (words < 2 || value === COUNTLESS) return null;
  if (FIXED.some(([n, name]) => n === value && name === after)) return null;
  if (value < 1e6) return small(value);
  // "Three million" reads well as it is.
  return words > 2 ? large(parts) : null;
}

/**
 * Persian numbers in words that are better read in digits: those of several words (هزار و نهصد و
 * چهل), percentages and days of a month. Single words (سه, پنجاه, هزار) stay, and so does everything
 * that may mean something else or be only a part: numbers next to each other (سی چهل), next to a gap
 * or cut off by a line break or comma, fractions, open ends (و اندی) and fixed names. In a range or
 * list (بیست و یک تا سی), either all numbers change or none.
 */
export function numbersInWords(text: string): NumberInWords[] {
  const tokens = tokenize(text);
  const numbers: { from: number; next: number; digits: string | null }[] = [];
  for (let i = 0; i < tokens.length;) {
    const number = parse(tokens, i);
    if (!number) {
      i++;
      continue;
    }
    const { next } = number;
    const after = tokens[next]?.apart ? undefined : tokens[next]?.word;
    const before = tokens[i].apart ? undefined : tokens[i - 1]?.word;
    const unclear =
      endsAsNumber(before) ||
      startsAsNumber(after) ||
      before === 'چند' ||
      before === 'چندین' ||
      (after === AND && OPEN_ENDED.has(tokens[next + 1]?.word));
    numbers.push({ from: i, next, digits: unclear ? null : inDigits(number, after) });
    i = next;
  }

  // Numbers joined by a word: from left to right, then back, so that a whole list stays in words.
  const link = (k: number, right: boolean) => {
    const { from, next } = numbers[k];
    const [word, other] = right ? [next, next + 1] : [from - 1, from - 2];
    const joint = tokens[word]?.word;
    if (joint !== AND && !RANGE.has(joint)) return true;
    if (!(right ? startsAsNumber : endsAsNumber)(tokens[other]?.word)) return true;
    // "هزار و نهصد، و چهل": one number in two parts, or two.
    if (joint === AND && (tokens[word].apart || tokens[Math.max(other, right ? 0 : from)].apart))
      return false;
    const neighbour = numbers[right ? k + 1 : k - 1];
    const touches = neighbour && (right ? neighbour.from === other : neighbour.next === other + 1);
    return !!touches && neighbour.digits !== null;
  };
  for (const right of [false, true]) {
    const order = numbers.map((_, k) => k);
    for (const k of right ? order.reverse() : order) {
      if (!link(k, right)) numbers[k].digits = null;
    }
  }
  return numbers.flatMap(({ from, next, digits: shown }) =>
    shown ? [{ start: tokens[from].start, end: tokens[next - 1].end, digits: shown }] : [],
  );
}
