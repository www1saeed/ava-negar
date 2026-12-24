import { levelGain, raiseLevel } from './raise-level';

/** Four seconds, a quarter of them at `speech`, the rest at `noise`; same cases as in Kotlin. */
const audio = (speech: number, noise: number) =>
  Float32Array.from({ length: 64_000 }, (_, i) => (i % 16_000 < 4_000 ? speech : noise));

describe('raiseLevel', () => {
  it('raises quiet speech to the target', () => {
    const samples = audio(0.01, 0.0005);
    raiseLevel(samples);
    expect(samples[0]).toBeCloseTo(0.1);
    expect(samples[8_000]).toBeCloseTo(0.005);
  });

  it('raises by 30 dB at most and leaves loud, silent and very short audio alone', () => {
    expect(levelGain(audio(0.001, 0))).toBe(30);
    expect(levelGain(audio(0.2, 0.001))).toBe(1);
    expect(levelGain(audio(0, 0))).toBe(1);
    expect(levelGain(audio(0.01, 0).subarray(0, 319))).toBe(1);
  });

  it('leaves noise without speech alone', () => {
    expect(levelGain(audio(0.003, 0.003))).toBe(1);
    expect(levelGain(audio(0.005, 0.003))).toBe(1);
  });

  it('raises in spite of a click, which is clamped', () => {
    const samples = audio(0.01, 0.0005);
    samples[30_000] = 0.6;
    expect(levelGain(samples)).toBeCloseTo(10);
    raiseLevel(samples);
    expect(samples[30_000]).toBe(1);
  });

  it('does not clip a short loud word in a long pause', () => {
    const samples = audio(0.002, 0.0005);
    samples.fill(0.5, 0, 1_600); // A fortieth of the time.
    expect(levelGain(samples)).toBeCloseTo(2);
  });

  it('leaves damaged audio as it is', () => {
    const samples = audio(0.01, 0.0005);
    samples[5] = NaN;
    expect(levelGain(samples)).toBe(1);
  });
});
