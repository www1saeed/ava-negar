/**
 * The sentence-pause splitting of the app, with every intermediate value kept, so the algorithm
 * page can draw it. Same rules as `findSentenceEnd` in the app's `pcm-audio.ts` and the Android
 * plugin's `PauseSplitter.kt`: pieces of at most 28 s, each cut in the longest clear pause of
 * its last 12 s, else in the quietest window.
 */

export interface SplitSettings {
  /** Longest piece. */
  readonly maxSeconds: number;
  /** How far back from the limit to look for a pause. */
  readonly searchSeconds: number;
  /** Size of the windows whose loudness is compared. */
  readonly windowMs: number;
  /** Shortest quiet stretch that counts as a pause between sentences. */
  readonly minPauseMs: number;
}

export const APP_SETTINGS: SplitSettings = {
  maxSeconds: 28,
  searchSeconds: 12,
  windowMs: 20,
  minPauseMs: 250,
};

/** A quiet stretch inside the search zone, in seconds from the start of the audio. */
export interface Pause {
  readonly start: number;
  readonly end: number;
  /** Long enough to count as the end of a sentence. */
  readonly clear: boolean;
}

/** One cut, with what led to it. */
export interface Cut {
  /** Where the piece ends, in seconds. */
  readonly at: number;
  /** The search zone before the limit. */
  readonly searchFrom: number;
  readonly limit: number;
  /** Energy below this counts as quiet (mean square per window). */
  readonly quiet: number;
  readonly pauses: readonly Pause[];
  /** The pause the cut lies in, or undefined when the quietest window was used. */
  readonly chosen?: Pause;
}

/** All cuts of `samples`, the way the app splits a long file. */
export function splitDemo(samples: Float32Array, rate: number, settings = APP_SETTINGS): Cut[] {
  const max = Math.round(settings.maxSeconds * rate);
  const cuts: Cut[] = [];
  let start = 0;
  while (samples.length - start > max) {
    const cut = findCut(samples.subarray(start, start + max), rate, settings, start / rate);
    cuts.push(cut);
    start = Math.round(cut.at * rate);
  }
  return cuts;
}

/** Same steps as the app's `findSentenceEnd`; `offset` only shifts the reported seconds. */
export function findCut(
  piece: Float32Array,
  rate: number,
  settings: SplitSettings,
  offset = 0,
): Cut {
  const window = Math.max(1, Math.round((settings.windowMs / 1000) * rate));
  const search = Math.min(piece.length, Math.round(settings.searchSeconds * rate));
  const minPause = Math.max(1, Math.round(settings.minPauseMs / settings.windowMs));
  const from = piece.length - search;
  const count = Math.floor(search / window);
  const seconds = (i: number) => offset + i / rate;
  const energy = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let i = from + w * window; i < from + (w + 1) * window; i++) sum += piece[i] * piece[i];
    energy[w] = sum / window;
  }
  const sorted = Array.from(energy).sort((a, b) => a - b);
  const floor = sorted[Math.floor(count * 0.1)] ?? 0;
  const median = sorted[Math.floor(count / 2)] ?? 0;
  const quiet = Math.max(Math.min(floor * 4, median * 0.25), 1e-9);

  const pauses: Pause[] = [];
  let best: Pause | undefined;
  let bestLength = 0;
  let bestAt = -1;
  for (let w = 0, run = 0; w <= count; w++) {
    if (w < count && energy[w] <= quiet) {
      run++;
      continue;
    }
    if (run > 0) {
      const pause = {
        start: seconds(from + (w - run) * window),
        end: seconds(from + w * window),
        clear: run >= minPause,
      };
      pauses.push(pause);
      if (run >= bestLength) {
        bestLength = run;
        bestAt = w - Math.ceil(run / 2);
        best = pause;
      }
    }
    run = 0;
  }
  let quietest = 0;
  for (let w = 1; w < count; w++) if (energy[w] <= energy[quietest]) quietest = w;
  const clear = bestLength >= minPause;
  const at = clear ? bestAt : quietest;
  return {
    at: seconds(from + at * window + Math.floor(window / 2)),
    searchFrom: seconds(from),
    limit: seconds(piece.length),
    quiet,
    pauses,
    chosen: clear ? best : undefined,
  };
}

/** Small deterministic random numbers, so a seed always gives the same recording. */
function random(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0x100000000;
  };
}

/**
 * A speech-like test recording: words of 0.15–0.5 s with short gaps between them, sentences of
 * 4–9 words ending in a pause of 0.5–1.2 s, over a noise floor of `noise` (0–0.1).
 */
export function syntheticSpeech(seconds: number, rate: number, seed: number, noise: number) {
  const next = random(seed);
  const samples = new Float32Array(Math.round(seconds * rate));
  let t = 0.3;
  while (t < seconds) {
    const words = 4 + Math.floor(next() * 6);
    for (let w = 0; w < words && t < seconds; w++) {
      const length = 0.15 + next() * 0.35;
      const loud = 0.3 + next() * 0.6;
      const pitch = 90 + next() * 160;
      const a = Math.round(t * rate);
      const b = Math.min(samples.length, Math.round((t + length) * rate));
      for (let i = a; i < b; i++) {
        const x = (i - a) / (b - a);
        samples[i] = loud * Math.sin(Math.PI * x) * Math.sin((2 * Math.PI * pitch * i) / rate);
      }
      t += length + 0.04 + next() * 0.14;
    }
    t += 0.5 + next() * 0.7;
  }
  for (let i = 0; i < samples.length; i++) samples[i] += noise * (next() * 2 - 1);
  return samples;
}

/** Min and max per column, for drawing a waveform `columns` wide. */
export function envelope(samples: Float32Array, columns: number): [number, number][] {
  const per = samples.length / columns;
  return Array.from({ length: columns }, (_, c) => {
    let lo = 0;
    let hi = 0;
    for (let i = Math.floor(c * per); i < Math.floor((c + 1) * per); i++) {
      if (samples[i] < lo) lo = samples[i];
      if (samples[i] > hi) hi = samples[i];
    }
    return [lo, hi];
  });
}
