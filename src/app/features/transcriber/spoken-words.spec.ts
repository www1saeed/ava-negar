import type { SpokenAudio } from '../../core/domain';
import { rawWords, SpokenWords } from './spoken-words';

const audio = (): SpokenAudio => ({ url: 'blob:x', release: vi.fn() });
const times = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => ({ start: from + i * 1000, end: from + i * 1000 + 300 }));

/** The place of `word` in `text`. */
const at = (text: string, word: string) => {
  const start = text.indexOf(word);
  return { start, end: start + word.length };
};

describe('SpokenWords', () => {
  it('finds cleaned, corrected and edited words in the audio', () => {
    const spoken = new SpokenWords();
    const raw = 'او می رود سال هزار و نهصد و چهل موزوع بود';
    const text = 'او می‌رود سال ۱۹۴۰ موضوع خوب بود';
    const a = audio();
    spoken.insert('', 0, raw, times(11), a);
    const find = (word: string) => spoken.find(raw, text, at(text, word));
    expect(find('او')).toEqual({ audio: a, start: 0, end: 900 });
    expect(find('می‌رود')).toEqual({ audio: a, start: 700, end: 2900 });
    expect(find('سال')).toMatchObject({ start: 2700, end: 3900 });
    expect(find('بود')).toMatchObject({ start: 9700 });
    // The number and the corrected word stand side by side: heard together.
    const number = find('۱۹۴۰')!;
    expect(number.start).toBe(3700);
    expect(number.end).toBeGreaterThanOrEqual(8900);
  });

  it('keeps the words of each dictation apart, also one in the middle', () => {
    const spoken = new SpokenWords();
    const [a, b] = [audio(), audio()];
    spoken.insert('', 0, 'یک دو', times(2), a);
    spoken.insert('یک دو', 2, 'سه', times(1, 7000), b);
    const text = 'یک سه دو';
    expect(spoken.find(text, text, at(text, 'سه'))).toMatchObject({ audio: b, start: 6700 });
    expect(spoken.find(text, text, at(text, 'دو'))).toMatchObject({ audio: a, start: 700 });
    // Over two recordings there is nothing to play as one.
    expect(spoken.find(text, text, { start: 0, end: text.length })).toBeNull();
  });

  it('knows nothing of text from before or without times', () => {
    const spoken = new SpokenWords();
    spoken.insert('قدیم بود', 8, 'تازه', times(1), audio());
    const text = 'قدیم بود\nتازه';
    expect(spoken.find(text, text, at(text, 'بود'))).toBeNull();
    expect(spoken.find(text, text, at(text, 'تازه'))).not.toBeNull();
    expect(spoken.find('دیگر', 'دیگر', { start: 0, end: 4 })).toBeNull();
  });

  it('lets go of the audio when cleared, and of the oldest when there is too much', () => {
    const spoken = new SpokenWords();
    const [a, b] = [audio(), audio()];
    const hour = 3_600_000;
    spoken.insert('', 0, 'یک', times(1, 1.5 * hour), a);
    expect(a.release).not.toHaveBeenCalled();
    const before = spoken.snapshot();
    spoken.insert('یک', 2, 'دو', times(1, hour), b);
    expect(a.release).toHaveBeenCalledTimes(1);
    spoken.restore(before); // Its audio is gone.
    expect(spoken.find('یک', 'یک', { start: 0, end: 2 })).toBeNull();
    spoken.clear();
    expect(b.release).toHaveBeenCalledTimes(1);
  });
});

describe('SpokenWords.timed', () => {
  it('gives the words of one source their times, also without the audio', () => {
    const spoken = new SpokenWords();
    spoken.insert('', 0, 'سال هزار و نهصد بود', times(5), audio());
    spoken.releaseAudio();
    const words = spoken.timed('سال هزار و نهصد بود', 'سال ۱۹۰۰\nخوب بود')!;
    expect(words.map((w) => [w.text, w.time?.start, w.newLine])).toEqual([
      ['سال', 0, true],
      // Both share the time of the three words they stand for.
      ['۱۹۰۰', 1000, false],
      ['خوب', 2150, true],
      ['بود', 4000, false],
    ]);
  });

  it('gives a typed line next to a changed word no time', () => {
    const spoken = new SpokenWords();
    spoken.insert('', 0, 'محققان دانشگاه بود', times(3));
    const words = spoken.timed('محققان دانشگاه بود', 'عنوان من\nپژوهشگران دانشگاه بود\nپایان')!;
    expect(words.map((w) => w.time?.start ?? null)).toEqual([null, null, 0, 1000, 2000, null]);
  });

  it('gives nothing for two sources, unless one is gone from the text', () => {
    const spoken = new SpokenWords();
    spoken.insert('', 0, 'یک دو', times(2));
    expect(spoken.timed('یک دو', 'یک دو')).not.toBeNull();
    spoken.insert('یک دو', 5, 'سه چهار', times(2));
    const raw = 'یک دو\nسه چهار';
    expect(spoken.timed(raw, raw)).toBeNull();
    expect(spoken.timed(raw, 'سه چهار')).toHaveLength(2);
    expect(spoken.timed(raw, 'تایپ')).toBeNull();
    expect(spoken.timed('دیگر', 'دیگر')).toBeNull();
  });
});

describe('rawWords', () => {
  it('finds a word in a long text with changes everywhere', () => {
    // Every tenth word was two words, every seventh is spelled differently.
    const raw: string[] = [];
    const text: string[] = [];
    const place: number[] = [];
    for (let i = 0; i < 6000; i++) {
      place.push(raw.length);
      const word = `w${i % 900}`;
      if (i % 10 === 0) raw.push(word, 'x');
      else raw.push(i % 7 ? word : `${word}?`);
      text.push(i % 10 === 0 ? `${word}x` : word);
    }
    for (const i of [1, 2, 1503, 3001, 5998]) expect(rawWords(raw, text, i, i)?.[0]).toBe(place[i]);
  });

  it('gives nothing for text that was not spoken', () => {
    const long = Array.from({ length: 3000 }, (_, i) => `w${i}`);
    const other = Array.from({ length: 3000 }, (_, i) => `v${i}`);
    expect(rawWords(long, other, 1500, 1500)).toBeNull();
    expect(rawWords(['a'], ['a', 'b'], 1, 1)).toBeNull();
  });
});
