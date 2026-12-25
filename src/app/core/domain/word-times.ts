import { insideNumber } from './number-words';

/** When a word was spoken, in milliseconds from the start of the audio. */
export interface WordTime {
  readonly start: number;
  /** Where its last token begins: the word itself ends a little later. */
  readonly end: number;
}

/**
 * The times of the words of `text` (as split at white space) from the recognizer's tokens, whose
 * times start at `offset`. Null for each word the tokens do not spell; a model without times
 * (Whisper) gives only those.
 */
export function wordTimes(
  text: string,
  tokens: readonly string[] = [],
  times: readonly number[] = [],
  offset = 0,
): (WordTime | null)[] {
  const spoken: { text: string; start: number; end: number }[] = [];
  let inWord = false;
  tokens.forEach((token, i) => {
    const time = Math.round(offset + times[i]);
    for (const char of token) {
      const space = /\s/u.test(char);
      if (!space && inWord) {
        const word = spoken[spoken.length - 1];
        word.text += char;
        word.end = time;
      } else if (!space) {
        spoken.push({ text: char, start: time, end: time });
      }
      inWord = !space;
    }
  });
  const words = text.split(/\s+/u).filter(Boolean);
  if (tokens.length !== times.length) return words.map(() => null);
  // Normally the same words. Otherwise those before the first and after the last difference.
  const extra = spoken.length - words.length;
  const same = (i: number, shift: number) => words[i] === spoken[i + shift]?.text;
  let head = 0;
  while (head < words.length && same(head, 0)) head++;
  let tail = words.length;
  while (tail > head && same(tail - 1, extra)) tail--;
  return words.map((_, i) => {
    const word = i < head ? spoken[i] : i >= tail ? spoken[i + extra] : null;
    return word && { start: word.start, end: word.end };
  });
}

/**
 * From the last token of a word to the next word. People reading single sentences aloud paused
 * longer than 1.5 s 23 times and longer than 2 s 12 times in 3,806 gaps (150 FLEURS recordings).
 */
const PARAGRAPH_PAUSE_MS = 2000;
/** Looking for the next word must not leave a line for every few words. */
const MIN_PARAGRAPH_WORDS = 8;

const PREFIX = /^ن?می$/u;
const SUFFIX = /^(?:ها(?:ی|یی|یم|یت|یش)?|تر(?:ین)?|ام|ات|اش|ای|اند)$/u;

/** `text` with a line break in place of the space where the speaker paused for long. */
export function breakAtPauses(text: string, words: readonly (WordTime | null)[] = []): string {
  const spoken = text.trim().split(/\s+/u);
  let word = 0;
  let since = 0;
  return text.replace(/(\S)\s+(?=\S)/gu, (space, before: string) => {
    word++;
    since++;
    const [last, next] = [words[word - 1], words[word]];
    const pause = last && next ? next.start - last.end : 0;
    if (pause < PARAGRAPH_PAUSE_MS || since < MIN_PARAGRAPH_WORDS) return space;
    // Parts of one word or number: the cleanup joins them only within a line.
    if (PREFIX.test(spoken[word - 1]) || SUFFIX.test(spoken[word])) return space;
    if (insideNumber(spoken[word - 1], spoken[word])) return space;
    since = 0;
    return `${before}\n`;
  });
}

/** Audio that is still there after it became text, to check words by ear. */
export interface SpokenAudio {
  /** For an audio element. */
  readonly url: string;
  /** Deletes it, if it belongs to the app. */
  release(): void;
}
