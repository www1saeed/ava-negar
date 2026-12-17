import { APP_SETTINGS, envelope, findCut, splitDemo, syntheticSpeech } from './pause-demo';

const RATE = 2000;

describe('splitDemo', () => {
  it('cuts in the long pause after a sentence, not in a short gap between words', () => {
    const audio = new Float32Array(40 * RATE).map((_, i) => 0.5 * Math.sin(i / 3));
    audio.fill(0, 22 * RATE, 23 * RATE); // sentence end
    audio.fill(0, 27.7 * RATE, 27.8 * RATE); // gap between words
    const [cut] = splitDemo(audio, RATE);
    expect(cut.at).toBeGreaterThan(22);
    expect(cut.at).toBeLessThan(23);
    expect(cut.chosen).toEqual({ start: 22, end: 23, clear: true });
    expect(cut.pauses.some((p) => !p.clear)).toBe(true);
    expect(cut.searchFrom).toBe(16);
    expect(cut.limit).toBe(28);
  });

  it('falls back to the quietest window when there is no clear pause', () => {
    const audio = new Float32Array(30 * RATE).map((_, i) => 0.5 * Math.sin(i / 3));
    const cut = findCut(audio.subarray(0, 28 * RATE), RATE, APP_SETTINGS);
    expect(cut.chosen).toBeUndefined();
    expect(cut.at).toBeGreaterThanOrEqual(16);
    expect(cut.at).toBeLessThanOrEqual(28);
  });

  it('keeps every piece within the limit on synthetic speech', () => {
    const audio = syntheticSpeech(90, RATE, 7, 0.02);
    const cuts = splitDemo(audio, RATE);
    expect(cuts.length).toBeGreaterThanOrEqual(3);
    let start = 0;
    for (const cut of cuts) {
      expect(cut.at - start).toBeLessThanOrEqual(28);
      expect(cut.chosen).toBeDefined();
      start = cut.at;
    }
  });
});

describe('syntheticSpeech', () => {
  it('is the same for the same seed', () => {
    expect(syntheticSpeech(5, RATE, 3, 0.01)).toEqual(syntheticSpeech(5, RATE, 3, 0.01));
    expect(syntheticSpeech(5, RATE, 3, 0.01)).not.toEqual(syntheticSpeech(5, RATE, 4, 0.01));
  });
});

describe('envelope', () => {
  it('returns min and max per column', () => {
    expect(envelope(Float32Array.from([0.5, -0.25, 0.125, -0.75]), 2)).toEqual([
      [-0.25, 0.5],
      [-0.75, 0.125],
    ]);
  });
});
