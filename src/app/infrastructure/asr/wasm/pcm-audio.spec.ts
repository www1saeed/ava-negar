import { splitAtPauses } from './pcm-audio';

const RATE = 100; // tiny sample rate keeps the arrays small

/** Loud audio with silent gaps at the given seconds. */
function speech(seconds: number, pausesAt: readonly number[] = []): Float32Array {
  const samples = new Float32Array(seconds * RATE).fill(0.5);
  for (const at of pausesAt) samples.fill(0, at * RATE, at * RATE + 10);
  return samples;
}

const options = { sampleRate: RATE, maxSeconds: 30, searchSeconds: 5, windowMs: 100 };

describe('splitAtPauses', () => {
  it('keeps short audio in one piece', () => {
    const pieces = splitAtPauses(speech(12), options);
    expect(pieces.map((p) => p.length)).toEqual([12 * RATE]);
  });

  it('returns nothing for empty audio', () => {
    expect(splitAtPauses(new Float32Array(0), options)).toEqual([]);
  });

  it('cuts long audio in the pause before the limit', () => {
    const pieces = splitAtPauses(speech(70, [27, 55]), options);
    expect(pieces.length).toBe(3);
    // Each cut lands inside a silent gap, so the piece ends on silence.
    expect(pieces[0].length).toBeGreaterThanOrEqual(27 * RATE);
    expect(pieces[0].length).toBeLessThanOrEqual(27 * RATE + 10);
    expect(pieces[0].at(-1)).toBe(0);
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(30 * RATE);
  });

  it('cuts at the limit when there is no pause, and loses no samples', () => {
    const audio = speech(65);
    const pieces = splitAtPauses(audio, options);
    expect(pieces.every((p) => p.length <= 30 * RATE)).toBe(true);
    expect(pieces.reduce((n, p) => n + p.length, 0)).toBe(audio.length);
  });

  it('returns copies that can be transferred on their own', () => {
    const audio = speech(40);
    const pieces = splitAtPauses(audio, options);
    for (const piece of pieces) expect(piece.buffer).not.toBe(audio.buffer);
  });
});
