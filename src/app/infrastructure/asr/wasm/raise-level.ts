/** Loudness the louder parts of a piece are raised to (root mean square, full scale is 1). */
const TARGET = 0.1;
/** At most 30 dB. */
const MAX_GAIN = 30;
/** Speech stands out from its pauses by at least 10 dB; noise alone does not and stays quiet. */
const MIN_CONTRAST = 10;
/** 20 ms at 16 kHz. */
const WINDOW = 320;

/**
 * Raises the level of a quiet piece of 16 kHz audio in place: quiet speech is recognized worse.
 * Louder audio and noise without speech stay as they are. Measured with 324 Persian sentences, see
 * https://github.com/www1saeed/ava-negar/pull/139. The Android plugin does the same
 * (LevelRaiser.kt).
 */
export function raiseLevel(samples: Float32Array): void {
  const gain = levelGain(samples);
  if (gain === 1) return;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  }
}

/** 1 for audio that is loud enough, silent, only noise, damaged or too short to tell. */
export function levelGain(samples: Float32Array): number {
  const count = Math.floor(samples.length / WINDOW);
  if (!count) return 1;
  const energy = new Float64Array(count);
  const peaks = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    let peak = 0;
    for (let i = w * WINDOW; i < (w + 1) * WINDOW; i++) {
      sum += samples[i] * samples[i];
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    // Not a number, from a damaged file: leave everything as it is.
    if (!Number.isFinite(sum)) return 1;
    energy[w] = sum / WINDOW;
    peaks[w] = peak;
  }
  energy.sort();
  peaks.sort();
  const at = (share: number) => Math.floor((count - 1) * share);
  const loud = energy[at(0.95)];
  if (loud === 0 || loud < energy[at(0.1)] * MIN_CONTRAST) return 1;
  // Without the loudest hundredth: a click must not keep the speech quiet. It is clamped.
  const limit = 1 / peaks[at(0.99)];
  return Math.max(1, Math.min(MAX_GAIN, TARGET / Math.sqrt(loud), limit));
}
