import { levelGain, raiseLevel } from './raise-level';

/** One second with a constant level, the same cases as in the Kotlin test. */
const level = (value: number, length = 16_000) => new Float32Array(length).fill(value);

describe('raiseLevel', () => {
  it('raises quiet audio to the target', () => {
    const samples = level(0.01);
    raiseLevel(samples);
    expect(samples[0]).toBeCloseTo(0.1);
  });

  it('raises by 30 dB at most and leaves loud, silent and very short audio alone', () => {
    expect(levelGain(level(0.001))).toBe(30);
    expect(levelGain(level(0.2))).toBe(1);
    expect(levelGain(level(0))).toBe(1);
    expect(levelGain(level(0.01, 319))).toBe(1);
  });

  it('never clips: a single word in a long pause keeps its shape', () => {
    const samples = level(0.001);
    samples.fill(0.5, 0, 320); // Less than a twentieth of the time.
    expect(levelGain(samples)).toBeCloseTo(2);
  });
});
