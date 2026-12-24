/** Loudness the louder parts of a piece are raised to (root mean square, full scale is 1). */
const TARGET = 0.1;
/** At most 30 dB, so that noise without speech stays noise. */
const MAX_GAIN = 30;
/** 20 ms at 16 kHz. */
const WINDOW = 320;

/**
 * Raises the level of a quiet piece of 16 kHz audio in place: quiet speech is recognized worse.
 * Louder audio stays as it is, and nothing is clipped. Measured with 324 Persian sentences, see
 * https://github.com/www1saeed/ava-negar/issues/104. The Android plugin does the same
 * (LevelRaiser.kt).
 */
export function raiseLevel(samples: Float32Array): void {
  const gain = levelGain(samples);
  if (gain === 1) return;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
}

/** 1 for audio that is loud enough, silent or too short to tell. */
export function levelGain(samples: Float32Array): number {
  const count = Math.floor(samples.length / WINDOW);
  if (!count) return 1;
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (!peak) return 1;
  const energy = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let i = w * WINDOW; i < (w + 1) * WINDOW; i++) sum += samples[i] * samples[i];
    energy[w] = sum / WINDOW;
  }
  // The loudest twentieth is left out: a click or a cough does not count.
  const loudness = Math.sqrt(energy.sort()[Math.floor((count - 1) * 0.95)]);
  return Math.max(1, Math.min(MAX_GAIN, TARGET / Math.max(loudness, 1e-9), 1 / peak));
}
