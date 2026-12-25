/** A word of the text and when it was spoken, in ms; null where it was typed or changed too much. */
export interface TimedWord {
  readonly text: string;
  readonly time: { readonly start: number; readonly end: number } | null;
  /** A new line of the text begins with it. */
  readonly newLine: boolean;
}

interface Word {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

interface Cue {
  readonly start: number;
  readonly end: number;
  readonly text: string;
}

/** Usual limits for subtitles: two lines, not longer on screen than one can keep in mind. */
const LINE_CHARS = 42;
const CUE_CHARS = 2 * LINE_CHARS;
const CUE_MS = 7000;
/** A pause this long ends the subtitle. */
const PAUSE_MS = 700;
/** The recognizer's times are where a word's first and last token begin, a little late. */
const BEFORE_MS = 200;
const AFTER_MS = 600;
/** For a typed word. */
const WORD_MS = 400;
/** Long enough to be read, where the next one leaves the time. */
const MIN_CUE_MS = 1200;

const SENTENCE_END = /[.!?؟…][»"”)\]]*$/u;

/**
 * Subtitles in the SubRip format. Lines nobody spoke (typed ones) are left out, as they have no
 * time; single typed words stay with the words around them.
 */
export function toSrt(words: readonly TimedWord[]): string {
  return cues(words)
    .map((cue, i) => `${i + 1}\r\n${time(cue.start)} --> ${time(cue.end)}\r\n${cue.text}\r\n`)
    .join('\r\n');
}

function cues(words: readonly TimedWord[]): Cue[] {
  const groups = lines(words).flatMap(split);
  let previous = 0;
  return groups.map((group, i): Cue => {
    const next = groups[i + 1]?.[0].start ?? Infinity;
    const start = Math.max(group[0].start - BEFORE_MS, groups[i - 1]?.at(-1)?.end ?? 0, previous);
    const end = Math.max(group.at(-1)!.end, start + MIN_CUE_MS);
    // Never into the next one, which may begin a little early.
    const free = next - Math.min(BEFORE_MS, Math.max(0, next - group.at(-1)!.end));
    previous = Math.max(Math.min(end, free), start + 1);
    return { start, end: previous, text: wrap(group) };
  });
}

/** The lines of the text with a time for every word, without lines that have none at all. */
function lines(words: readonly TimedWord[]): Word[][] {
  const all: TimedWord[][] = [];
  for (const word of words) {
    if (word.newLine || !all.length) all.push([]);
    all[all.length - 1].push(word);
  }
  const spoken = all.filter((line) => line.some((w) => w.time)).flat();
  const timed: Word[] = [];
  for (let i = 0; i < spoken.length;) {
    const { text, time } = spoken[i];
    const last = timed.at(-1)?.end ?? 0;
    if (time) {
      const next = spoken[i + 1]?.time?.start ?? Infinity;
      const start = Math.max(time.start, last);
      timed.push({ text, start, end: Math.max(start, Math.min(time.end + AFTER_MS, next)) });
      i++;
      continue;
    }
    // Typed words take the time between the spoken ones around them, but do not fill a pause.
    let n = i;
    while (n < spoken.length && !spoken[n].time) n++;
    const from = i ? last : Math.max(0, spoken[n].time!.start - BEFORE_MS);
    const to = Math.max(from, spoken[n]?.time?.start ?? from);
    const each = Math.min(WORD_MS, (to - from) / (n - i));
    // At the start of a line they belong to what follows, else to what came before.
    const line = i ? spoken.findIndex((w, k) => k >= i && w.newLine) : 0;
    for (let k = i; k < n; k++) {
      const start = line >= 0 && k >= line ? to - each * (n - k) : from + each * (k - i);
      timed.push({ text: spoken[k].text, start, end: start + each });
    }
    i = n;
  }
  const result: Word[][] = [];
  spoken.forEach((word, i) => {
    if (word.newLine || !result.length) result.push([]);
    result[result.length - 1].push(timed[i]);
  });
  return result;
}

/** One line of the text as subtitles: at sentence ends and pauses, and where it gets too long. */
function split(line: Word[]): Word[][] {
  const result: Word[][] = [];
  let group: Word[] = [];
  const close = () => {
    if (group.length) result.push(group);
    group = [];
  };
  for (const word of line) {
    const last = group.at(-1);
    if (last && (SENTENCE_END.test(last.text) || word.start - last.end >= PAUSE_MS)) close();
    group.push(word);
    while (group.length > 1 && isTooLong(group)) {
      const cut = bestCut(group);
      result.push(group.slice(0, cut));
      group = group.slice(cut);
    }
  }
  close();
  return result;
}

const lengthOf = (words: readonly Word[]) => words.reduce((n, w) => n + w.text.length + 1, -1);

const isTooLong = (words: readonly Word[]) =>
  lengthOf(words) > CUE_CHARS || words.at(-1)!.end - words[0].start > CUE_MS;

/** Before the word with the longest pause in the second half; without one, before the last word. */
function bestCut(words: readonly Word[]): number {
  let best = words.length - 1;
  let longest = 0;
  for (let i = words.length - 1; i >= Math.max(1, Math.floor(words.length / 2)); i--) {
    // A comma counts like a short pause.
    const comma = /[،؛,;:]$/u.test(words[i - 1].text) ? 300 : 0;
    const pause = words[i].start - words[i - 1].end + comma;
    if (pause > longest) [best, longest] = [i, pause];
  }
  return best;
}

/** On two lines of about the same length if one is too short for it. */
function wrap(words: readonly Word[]): string {
  let cut = 0;
  if (lengthOf(words) > LINE_CHARS) {
    let shortest = Infinity;
    for (let i = 1; i < words.length; i++) {
      const longer = Math.max(lengthOf(words.slice(0, i)), lengthOf(words.slice(i)));
      if (longer < shortest) [cut, shortest] = [i, longer];
    }
  }
  return [words.slice(0, cut), words.slice(cut)]
    .filter((line) => line.length)
    .map((line) => rightToLeft(line.map((w) => w.text).join(' ')))
    .join('\r\n');
}

/** Players that lay text out left to right would put full stops and numbers on the wrong side. */
function rightToLeft(line: string): string {
  const mark = '\u200f';
  const letter = /(?=\p{L})\p{Script=Arabic}/u;
  return (letter.test(line[0]) ? '' : mark) + line + (letter.test(line.at(-1)!) ? '' : mark);
}

function time(ms: number): string {
  const t = Math.round(ms);
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  const clock = [two(t / 3_600_000), two((t / 60_000) % 60), two((t / 1000) % 60)].join(':');
  return `${clock},${String(t % 1000).padStart(3, '0')}`;
}
