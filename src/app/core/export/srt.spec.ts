import { type TimedWord, toSrt } from './srt';

/** Words `step` ms apart; `|` begins a line, `*` marks a typed word, `~` a pause of 2 s before it. */
function words(text: string, step = 400): TimedWord[] {
  let at = 1000;
  return text.split(' ').map((word) => {
    if (word.includes('~')) at += 2000;
    const typed = word.includes('*');
    const time = typed ? null : { start: at, end: at + 100 };
    if (!typed) at += step;
    return { text: word.replace(/[|*~]/g, ''), time, newLine: word.includes('|') };
  });
}

const parse = (srt: string) =>
  srt
    .trim()
    .split('\r\n\r\n')
    .map((cue) => {
      const [n, times, ...lines] = cue.split('\r\n');
      const [start, end] = times.split(' --> ').map((t) => {
        const [h, m, s, ms] = t.split(/[:,]/).map(Number);
        return ((h * 60 + m) * 60 + s) * 1000 + ms;
      });
      return { n: Number(n), start, end, lines: lines.map((l) => l.replace(/\u200f/g, '')) };
    });

describe('toSrt', () => {
  it('writes numbered subtitles with times', () => {
    expect(toSrt(words('|سلام دنیا. ~خوبی؟'))).toBe(
      '1\r\n00:00:00,800 --> 00:00:02,100\r\nسلام دنیا.\u200f\r\n\r\n' +
        '2\r\n00:00:03,600 --> 00:00:04,800\r\nخوبی؟\u200f\r\n',
    );
    expect(
      toSrt([{ text: 'x', time: { start: 3_723_004, end: 3_723_004 }, newLine: true }]),
    ).toMatch(/01:02:02,804 --> 01:02:04,004/);
  });

  it('begins a new one at lines, sentence ends and pauses', () => {
    const cues = parse(toSrt(words('|یک دو. سه ~چهار پنج |شش')));
    expect(cues.map((c) => c.lines.join('/'))).toEqual(['یک دو.', 'سه', 'چهار پنج', 'شش']);
    expect(cues.map((c) => c.n)).toEqual([1, 2, 3, 4]);
  });

  it('splits long lines, keeps every word and never overlaps', () => {
    const text = '|' + Array.from({ length: 300 }, (_, i) => `واژه${i}`).join(' ');
    for (const step of [80, 400, 3000]) {
      const cues = parse(toSrt(words(text, step)));
      expect(cues.flatMap((c) => c.lines).join(' ')).toBe(text.slice(1));
      cues.forEach((cue, i) => {
        expect(cue.end).toBeGreaterThan(cue.start);
        if (i) expect(cue.start).toBeGreaterThanOrEqual(cues[i - 1].end);
        expect(cue.lines.length).toBeLessThanOrEqual(2);
        expect(cue.lines.join(' ').length).toBeLessThanOrEqual(84);
        expect(cue.end - cue.start).toBeLessThanOrEqual(7300);
      });
    }
  });

  it('leaves typed lines out and keeps typed words in their line', () => {
    const cues = parse(toSrt(words('|*عنوان *متن |*او یک *خوب دو *بود |*پایان')));
    expect(cues).toHaveLength(1);
    expect(cues[0].lines).toEqual(['او یک خوب دو بود']);
    expect(toSrt(words('|*تنها'))).toBe('');
  });

  it('does not let typed words fill a pause', () => {
    const at = (text: string, start: number | null, newLine = false): TimedWord => ({
      text,
      time: start === null ? null : { start, end: start },
      newLine,
    });
    const [hello, next] = parse(
      toSrt([
        ...[at('سلام', 1000, true), at('دوستان', 1400), at('عزیز', null)],
        ...[at('و', null, true), at('اکنون', 62_000)],
      ]),
    );
    expect(hello.lines).toEqual(['سلام دوستان عزیز']);
    expect(hello.end).toBeLessThan(3000);
    expect(next.lines).toEqual(['و اکنون']);
    expect(next.start).toBeGreaterThan(61_000);
  });
});
