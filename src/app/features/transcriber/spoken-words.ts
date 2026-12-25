import { Injectable, type OnDestroy, signal } from '@angular/core';
import type { SpokenAudio, WordTime } from '../../core/domain';
import { diffWords, MAX_DIFF_CELLS, splitWords } from './word-diff';
import type { TextRange } from './insertion';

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
/** In a long text, words are looked for this far around where they should be. */
const TEXT_WINDOW = 80;
const RAW_WINDOW = 400;
/** Replaced words are heard as a whole up to this many. */
const MAX_RUN = 12;

/**
 * The audio of what stands in the editor, while the user checks it. The times belong to the words
 * of the recognizer's text, which no edit changes; a word of the editor is found there by comparing
 * the two texts. Nothing is stored: it ends with the page, when the text is cleared or when the
 * setting is turned off.
 */
@Injectable()
export class SpokenWords implements OnDestroy {
  /** One entry for each word of the recognizer's text. */
  private readonly places = signal<readonly (SpokenPlace | null)[]>([]);
  private readonly audios: { readonly audio: SpokenAudio; readonly ms: number }[] = [];
  /** No longer there: a dictation moved later does not bring it back. */
  private readonly released = new WeakSet<SpokenAudio>();
  private player: HTMLAudioElement | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;

  /** A dictation comes into `raw` at `at`. */
  insert(
    raw: string,
    at: number,
    segment: string,
    words: readonly (WordTime | null)[] = [],
    heard?: SpokenAudio,
  ): void {
    const audio = heard && !this.released.has(heard) ? heard : undefined;
    const known = this.places();
    const count = splitWords(raw).length;
    const before = known.length === count ? known : new Array<null>(count).fill(null);
    const timed = splitWords(segment).map((_, i): SpokenPlace | null => {
      const time = words[i];
      return audio && time ? { audio, start: time.start, end: time.end } : null;
    });
    const index = splitWords(raw.slice(0, at)).length;
    this.places.set([...before.slice(0, index), ...timed, ...before.slice(index)]);
    if (audio && !this.audios.some((a) => a.audio === audio)) {
      this.audios.push({ audio, ms: timed.reduce((ms, t) => t?.end ?? ms, 0) });
      while (this.audios.length > 1 && this.audios.reduce((s, a) => s + a.ms, 0) > MAX_TOTAL_MS)
        this.drop(this.audios[0].audio);
    }
  }

  snapshot(): readonly (SpokenPlace | null)[] {
    return this.places();
  }

  /** Back to a snapshot, as long as its audio is there. */
  restore(places: readonly (SpokenPlace | null)[]): void {
    const there = new Set(this.audios.map((a) => a.audio));
    this.places.set(places.map((p) => (p && there.has(p.audio) ? p : null)));
  }

  /** Where `range` of the editor text was spoken; null where that is not known. */
  find(raw: string, text: string, range: TextRange): SpokenPlace | null {
    const places = this.places();
    if (!places.some(Boolean)) return null;
    const a = splitWords(raw);
    if (places.length !== a.length) return null;
    const first = splitWords(text.slice(0, range.start)).length;
    const last = first + splitWords(text.slice(range.start, range.end)).length - 1;
    if (last < first) return null;
    const words = rawWords(a, splitWords(text), first, last);
    const spoken = words && places.slice(words[0], words[1] + 1).filter((p) => p !== null);
    if (!spoken?.length || spoken.some((p) => p.audio !== spoken[0].audio)) return null;
    return {
      audio: spoken[0].audio,
      start: Math.max(0, spoken[0].start - BEFORE_MS),
      end: spoken[spoken.length - 1].end + AFTER_MS,
    };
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

  /** Lets go of all audio. */
  clear(): void {
    this.stop();
    for (const { audio } of this.audios.splice(0)) this.release(audio);
    this.places.set([]);
  }

  ngOnDestroy(): void {
    this.clear();
  }

  private drop(audio: SpokenAudio): void {
    this.stop();
    this.audios.splice(
      this.audios.findIndex((a) => a.audio === audio),
      1,
    );
    this.places.update((places) => places.map((p) => (p?.audio === audio ? null : p)));
    this.release(audio);
  }

  private release(audio: SpokenAudio): void {
    this.released.add(audio);
    audio.release();
  }
}

/**
 * The words of `a` (recognizer) that became the words `first` to `last` of `b` (editor), as first
 * and last index. A replaced run counts as a whole, unless both sides have as many words.
 */
export function rawWords(
  a: readonly string[],
  b: readonly string[],
  first: number,
  last: number,
): readonly [number, number] | null {
  if ((a.length + 1) * (b.length + 1) > MAX_DIFF_CELLS) {
    // Too long to compare as a whole: a part of both around the place.
    const fromB = Math.max(0, first - TEXT_WINDOW);
    const partB = b.slice(fromB, last + TEXT_WINDOW);
    const middle = Math.round((first / b.length) * a.length);
    const fromA = Math.max(0, middle - RAW_WINDOW);
    const partA = a.slice(fromA, middle + RAW_WINDOW);
    const same = diffWords(partA.join(' '), partB.join(' ')).filter((t) => t.kind === 'same');
    // Another part of the text, after large edits: rather nothing than a wrong place.
    if (same.length < partB.length / 2) return null;
    const found = rawWords(partA, partB, first - fromB, last - fromB);
    return found && [found[0] + fromA, found[1] + fromA];
  }
  let [i, j] = [0, 0];
  let from = -1;
  let to = -1;
  const add = (start: number, end: number) => {
    if (from < 0) from = start;
    to = end;
  };
  const tokens = diffWords(a.join(' '), b.join(' '));
  for (let k = 0; k < tokens.length && j <= last;) {
    if (tokens[k].kind === 'same') {
      if (j >= first) add(i, i);
      i++;
      j++;
      k++;
      continue;
    }
    let [removed, added] = [0, 0];
    for (; k < tokens.length && tokens[k].kind !== 'same'; k++) {
      if (tokens[k].kind === 'removed') removed++;
      else added++;
    }
    const [low, high] = [Math.max(first, j), Math.min(last, j + added - 1)];
    if (low <= high && removed) {
      if (removed === added) add(i + low - j, i + high - j);
      else if (removed <= MAX_RUN) add(i, i + removed - 1);
    }
    i += removed;
    j += added;
  }
  return from < 0 ? null : [from, to];
}
