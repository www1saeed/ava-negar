import { Injectable, type OnDestroy, signal } from '@angular/core';
import type { SpokenAudio, WordTime } from '../../core/domain';
import type { TimedWord } from '../../core/export/srt';
import type { TextRange } from './insertion';
import { diffWords, splitWords } from './word-diff';

/** The words of one dictation or file: what their times count from. */
type Source = readonly (WordTime | null)[];

/** When a word was spoken, in ms from the start of its recording or file. */
interface Spoken {
  readonly source: Source;
  readonly start: number;
  readonly end: number;
}

/** Where a piece of the text can be heard, in ms from the start of `audio`. */
export interface SpokenPlace {
  readonly audio: SpokenAudio;
  readonly start: number;
  readonly end: number;
}

/** Older audio goes once there is more than this: an hour takes 115 MB on Android. */
const MAX_TOTAL_MS = 2 * 60 * 60 * 1000;
/** Heard around a word: the time of its last token is where that token begins. */
const BEFORE_MS = 300;
const AFTER_MS = 600;
/** Replaced words count as a whole up to this many. */
const MAX_RUN = 12;

/**
 * When the words in the editor were spoken, and their audio while the user checks them. The times
 * belong to the words of the recognizer's text, which no edit changes; a word of the editor is
 * found there by comparing the two texts. Nothing is stored: it ends with the page or when the text
 * is cleared, the audio also when its setting is turned off.
 */
@Injectable()
export class SpokenWords implements OnDestroy {
  /** One entry for each word of the recognizer's text. */
  private readonly spoken = signal<readonly (Spoken | null)[]>([]);
  /** Oldest first. */
  private readonly audios = signal<
    readonly { readonly source: Source; readonly audio: SpokenAudio; readonly ms: number }[]
  >([]);
  /** No longer there: a dictation moved later does not bring it back. */
  private readonly released = new WeakSet<SpokenAudio>();
  private player: HTMLAudioElement | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  /** A dictation comes into `raw` at `at`. */
  insert(raw: string, at: number, segment: string, words: Source = [], audio?: SpokenAudio): void {
    const known = this.spoken();
    const count = splitWords(raw).length;
    const before = known.length === count ? known : new Array<null>(count).fill(null);
    const timed = splitWords(segment).map((_, i): Spoken | null => {
      const time = words[i];
      return time ? { source: words, start: time.start, end: time.end } : null;
    });
    const index = splitWords(raw.slice(0, at)).length;
    this.spoken.set([...before.slice(0, index), ...timed, ...before.slice(index)]);
    if (!audio || this.released.has(audio) || this.audios().some((a) => a.audio === audio)) return;
    const ms = timed.reduce((end, t) => t?.end ?? end, 0);
    this.audios.update((audios) => [...audios, { source: words, audio, ms }]);
    while (this.audios().length > 1 && this.audios().reduce((s, a) => s + a.ms, 0) > MAX_TOTAL_MS)
      this.releaseOldest();
  }

  snapshot(): readonly (Spoken | null)[] {
    return this.spoken();
  }

  restore(spoken: readonly (Spoken | null)[]): void {
    this.spoken.set(spoken);
  }

  /** Where `range` of the editor text can be heard; null where that is not known. */
  find(raw: string, text: string, range: TextRange): SpokenPlace | null {
    const audios = this.audios();
    const spoken = this.spoken();
    if (!audios.length) return null;
    const a = splitWords(raw);
    if (spoken.length !== a.length) return null;
    const first = splitWords(text.slice(0, range.start)).length;
    const last = first + splitWords(text.slice(range.start, range.end)).length - 1;
    if (last < first) return null;
    const words = rawWords(a, splitWords(text), first, last);
    const found = words && spoken.slice(words[0], words[1] + 1).filter((p) => p !== null);
    if (!found?.length || found.some((p) => p.source !== found[0].source)) return null;
    const audio = audios.find((a) => a.source === found[0].source)?.audio;
    return (
      (audio && {
        audio,
        start: Math.max(0, found[0].start - BEFORE_MS),
        end: found[found.length - 1].end + AFTER_MS,
      }) ??
      null
    );
  }

  /**
   * The words of the editor text with their times, for subtitles. Null when they come from more
   * than one recording or file, whose times have nothing to do with each other, or from none.
   */
  timed(raw: string, text: string): TimedWord[] | null {
    const spoken = this.spoken();
    const a = splitWords(raw);
    if (spoken.length !== a.length || !spoken.some(Boolean)) return null;
    const lines = text.split('\n').map(splitWords);
    const places = withoutTypedLines(rawPlaces(a, lines.flat()), lines);
    let source: Source | null = null;
    let n = 0;
    const words: TimedWord[] = [];
    for (const line of lines) {
      for (const [i, word] of line.entries()) {
        const at = n++;
        const place = places[at];
        const found = place && spoken.slice(place[0], place[1] + 1).filter((p) => p !== null);
        if (found?.some((p) => p.source !== (source ??= p.source))) return null;
        let time: WordTime | null = null;
        if (found?.length) {
          // Words that replaced others as a whole share their time.
          let first = at;
          while (first && places[first - 1] === place) first--;
          let count = at - first + 1;
          while (places[first + count] === place) count++;
          const { start } = found[0];
          const each = (found[found.length - 1].end - start) / count;
          time = { start: start + each * (at - first), end: start + each * (at - first + 1) };
        }
        words.push({ text: word, time, newLine: i === 0 });
      }
    }
    return source && words;
  }

  /** Plays the place once; another call stops it. Rejects where the audio cannot be played. */
  async play({ audio, start, end }: SpokenPlace): Promise<void> {
    this.stop();
    const player = new Audio(audio.url);
    this.player = player;
    player.currentTime = start / 1000;
    this.timer = setInterval(() => {
      if (player.currentTime * 1000 >= end || player.ended || player.error) this.stop();
    }, 20);
    try {
      await player.play();
    } catch (e) {
      if (this.player !== player) return; // Stopped before it began.
      this.stop();
      throw e;
    }
  }

  stop(): void {
    clearInterval(this.timer);
    this.player?.pause();
    this.player = null;
  }

  /** Lets go of all audio; the times stay. */
  releaseAudio(): void {
    this.stop();
    while (this.audios().length) this.releaseOldest();
  }

  clear(): void {
    this.releaseAudio();
    this.spoken.set([]);
  }

  ngOnDestroy(): void {
    this.clear();
  }

  private releaseOldest(): void {
    this.stop();
    const [{ audio }, ...others] = this.audios();
    this.audios.set(others);
    this.released.add(audio);
    audio.release();
  }
}

/**
 * For each word of `b` (editor) the words of `a` (recognizer) it came from, as first and last index.
 * A replaced run counts as a whole (the same pair for each word), unless both sides have as many.
 */
export function rawPlaces(
  a: readonly string[],
  b: readonly string[],
): (readonly [number, number] | null)[] {
  const places: (readonly [number, number] | null)[] = [];
  const tokens = diffWords(a.join(' '), b.join(' '));
  let i = 0;
  for (let k = 0; k < tokens.length;) {
    if (tokens[k].kind === 'same') {
      places.push([i, i]);
      i++;
      k++;
      continue;
    }
    let [removed, added] = [0, 0];
    for (; k < tokens.length && tokens[k].kind !== 'same'; k++) {
      if (tokens[k].kind === 'removed') removed++;
      else added++;
    }
    // A longer run is another text, not a correction.
    const run = removed && removed <= MAX_RUN ? ([i, i + removed - 1] as const) : null;
    for (let n = 0; n < added; n++) places.push(run && removed === added ? [i + n, i + n] : run);
    i += removed;
  }
  return places;
}

/**
 * A typed line next to a changed word looks like a part of what replaced that word. Only the lines
 * with other spoken words keep the time then.
 */
function withoutTypedLines(
  places: readonly (readonly [number, number] | null)[],
  lines: readonly (readonly string[])[],
): (readonly [number, number] | null)[] {
  let at = 0;
  const byLine = lines.map((line) => places.slice(at, (at += line.length)));
  const elsewhere = new Set(
    byLine.flatMap((line) => (new Set(line.filter(Boolean)).size > 1 ? line : [])),
  );
  return byLine.flatMap((line) => {
    const [only, ...others] = new Set(line.filter(Boolean));
    return only && !others.length && elsewhere.has(only) ? line.map(() => null) : line;
  });
}

/** The words of `a` that became the words `first` to `last` of `b`, as first and last index. */
export function rawWords(
  a: readonly string[],
  b: readonly string[],
  first: number,
  last: number,
): readonly [number, number] | null {
  const found = rawPlaces(a, b)
    .slice(first, last + 1)
    .filter((p) => p !== null);
  return found.length ? [found[0][0], found[found.length - 1][1]] : null;
}
