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
const OPEN_ENDED = new Set(['نیم', 'ربع', 'اندی', 'خرده', 'خورده', 'چند']);
/** Names and phrases that are written in words: One Thousand and One Nights, Si-o-se-pol. */
const FIXED: readonly (readonly [number, string])[] = [
  [1001, 'شب'],
  [33, 'پل'],
  [72, 'ملت'],
];
const AND = 'و';

const isNumber = (word: string | undefined) =>
  !!word &&
  (UNITS.has(word) ||
    TEENS.has(word) ||
    TENS.has(word) ||
    HUNDREDS.has(word) ||
    SCALES.has(word) ||
    ORDINALS.has(word) ||
    FRACTIONS.has(word));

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
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}\u200c]+/gu)) {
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

/**
 * Persian numbers in words that are better read in digits: those of several words (هزار و نهصد و
 * چهل), percentages and days of a month. Single words (سه, پنجاه, هزار) stay, and so does everything
 * that may mean something else: numbers next to each other (سی چهل), fractions, open ends (و اندی)
 * and fixed names.
 */
export function numbersInWords(text: string): NumberInWords[] {
  const tokens = tokenize(text);
  const found: NumberInWords[] = [];
  let i = 0;
  while (i < tokens.length) {
    const number = parse(tokens, i);
    if (!number) {
      i++;
      continue;
    }
    const { next, value, words, ordinal, parts } = number;
    const follows = (k: number) => (tokens[next + k]?.apart ? undefined : tokens[next + k]?.word);
    const before = tokens[i].apart ? undefined : tokens[i - 1]?.word;
    const after = follows(0);
    const unclear =
      isNumber(before) ||
      before === 'چند' ||
      before === 'چندین' ||
      isNumber(after) ||
      (after === AND && !tokens[next + 1]?.apart && OPEN_ENDED.has(follows(1) ?? '')) ||
      FIXED.some(([n, name]) => n === value && name === after);
    let shown: string | null = null;
    if (!unclear) {
      if (ordinal) {
        if (after && MONTHS.has(after) && value <= 31) shown = digits(value);
        else if (words > 1) shown = `${digits(value)}\u200cام`;
      } else if (after === 'درصد' || words > 1) {
        // "Three million" reads well as it is.
        if (value < 1e6) shown = small(value);
        else if (words > 2) shown = large(parts);
      }
    }
    if (shown) found.push({ start: tokens[i].start, end: tokens[next - 1].end, digits: shown });
    i = next;
  }
  return found;
}
