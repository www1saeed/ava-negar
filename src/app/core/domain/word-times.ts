/** When a word was spoken, in milliseconds from the start of the audio. */
export interface WordTime {
  readonly start: number;
  /** Where its last token begins: the word itself ends a little later. */
  readonly end: number;
}

/**
 * The times of the words of `text` (as split at white space) from the recognizer's tokens, whose
 * times start at `offset`. Undefined where the recognizer gives no times (Whisper) or the tokens do
 * not add up to the text.
 */
export function wordTimes(
  text: string,
  tokens: readonly string[] = [],
  times: readonly number[] = [],
  offset = 0,
): WordTime[] | undefined {
  if (tokens.length !== times.length) return undefined;
  const words: { start: number; end: number }[] = [];
  let spelled = '';
  let inWord = false;
  tokens.forEach((token, i) => {
    const time = Math.round(offset + times[i]);
    for (const char of token) {
      if (/\s/u.test(char)) {
        inWord = false;
        continue;
      }
      if (inWord) {
        words[words.length - 1].end = time;
      } else {
        words.push({ start: time, end: time });
        if (spelled) spelled += ' ';
      }
      spelled += char;
      inWord = true;
    }
  });
  return spelled === text.trim().replace(/\s+/gu, ' ') ? words : undefined;
}

/**
 * From the last token of a word to the next word. People reading single sentences aloud paused
 * longer than 1.5 s 23 times and longer than 2 s 12 times in 3,806 gaps (150 FLEURS recordings).
 */
const PARAGRAPH_PAUSE_MS = 2000;
/** Looking for the next word must not leave a line for every few words. */
const MIN_PARAGRAPH_WORDS = 8;

/** `text` with a line break in place of the space where the speaker paused for long. */
export function breakAtPauses(text: string, words: readonly WordTime[] | undefined): string {
  if (!words) return text;
  let word = 0;
  let since = 0;
  return text.replace(/(\S)\s+(?=\S)/gu, (space, before: string) => {
    word++;
    since++;
    const pause = words[word] ? words[word].start - words[word - 1].end : 0;
    if (pause < PARAGRAPH_PAUSE_MS || since < MIN_PARAGRAPH_WORDS) return space;
    since = 0;
    return `${before}\n`;
  });
}
