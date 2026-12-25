import { breakAtPauses, wordTimes, type WordTime } from './word-times';

describe('wordTimes', () => {
  it('joins tokens to words and shifts them', () => {
    const tokens = [' مح', 'قق', ' <unk>', ' ', 'دو'];
    expect(wordTimes('محقق <unk> دو', tokens, [100, 200, 900, 1000, 1040], 5000)).toEqual([
      { start: 5100, end: 5200 },
      { start: 5900, end: 5900 },
      { start: 6040, end: 6040 },
    ]);
  });

  it('gives nothing rather than wrong times', () => {
    expect(wordTimes('یک دو')).toEqual([null, null]); // Whisper: no tokens with times.
    expect(wordTimes('یک دو', [' یک', ' دو'], [1])).toEqual([null, null]);
    expect(wordTimes('', [], [])).toEqual([]);
  });

  it('leaves out only the words that differ', () => {
    const at = (t: number) => ({ start: t, end: t });
    expect(wordTimes('a b c d', [' a', ' x', ' y', ' c', ' d'], [1, 2, 3, 4, 5])).toEqual([
      at(1),
      null,
      at(4),
      at(5),
    ]);
    expect(wordTimes('a b', [' a'], [1])).toEqual([at(1), null]);
  });
});

describe('breakAtPauses', () => {
  const text = Array.from({ length: 20 }, (_, i) => `w${i}`).join(' ');
  /** One word every 300 ms, with extra silence before the given words. */
  const times = (pauses: Record<number, number>): WordTime[] => {
    let at = 0;
    return Array.from({ length: 20 }, (_, i) => {
      at += 300 + (pauses[i] ?? 0);
      return { start: at, end: at + 100 };
    });
  };

  it('starts a paragraph after a long pause only', () => {
    const lines = breakAtPauses(text, times({ 5: 900, 10: 2500 })).split('\n');
    expect(lines.map((l) => l.split(' ')[0])).toEqual(['w0', 'w10']);
    expect(lines.join(' ')).toBe(text);
  });

  it('leaves no paragraph of a few words', () => {
    const lines = breakAtPauses(text, times({ 3: 4000, 9: 4000, 12: 4000 })).split('\n');
    expect(lines.map((l) => l.split(' ')[0])).toEqual(['w0', 'w9']);
  });

  it('does not split a word written in two parts', () => {
    const parts = text.replace('w9 w10 ', 'می رود ').replace('w15', 'ها');
    expect(breakAtPauses(parts, times({ 10: 4000, 15: 4000 }))).toBe(parts);
    const number = text.replace('w9 w10 w11 w12', 'هزار و نهصد و');
    expect(breakAtPauses(number, times({ 10: 4000 }))).toBe(number);
    expect(breakAtPauses(number, times({ 11: 4000 }))).toBe(number);
  });

  it('changes nothing without times', () => {
    expect(breakAtPauses(text, undefined)).toBe(text);
  });
});
