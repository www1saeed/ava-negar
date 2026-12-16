import { MOCK_RAW_TRANSCRIPTS } from '../asr/mock-speech-to-text.adapter';
import { NegarNormalizerAdapter } from './negar-normalizer.adapter';

const Z = '‌'; // ZWNJ / نیم‌فاصله

describe('Pipeline: raw ASR output → NegarNormalizerAdapter → clean Persian text', () => {
  const negar = new NegarNormalizerAdapter();

  it.each([
    // [raw recognizer output, expected clean text]
    ['سلام  من امروز به كتابخانه مي روم', 'سلام من امروز به کتابخانه می‌روم'],
    ['ما نمي توانيم دير برسيم', 'ما نمی‌توانیم دیر برسیم'],
    ['اين گوشي ها خيلي بزرگ تر هستند', 'این گوشی‌ها خیلی بزرگ‌تر هستند'],
    ['من خيلي خسته ام', `من خیلی خسته${Z}ام`],
    ['جلسه ساعت 10 صبح شروع مي شود', 'جلسه ساعت ۱۰ صبح شروع می‌شود'],
    ['قيمت 25 درصد كمتر شده , درسته ?', 'قیمت ۲۵ درصد کمتر شده، درسته؟'],
    ['عدد ٣.٥ و 1,200 دلار', 'عدد ۳٫۵ و ۱٬۲۰۰ دلار'],
    // ZWNJ is dropped after non-joining letters: «دیوار ها» → «دیوارها».
    ['ديوار ها و در ها', 'دیوارها و درها'],
    ['بهترين كتاب هايشان', `بهترین کتاب${Z}هایشان`],
  ])('%s', (raw, expected) => {
    expect(negar.normalize(raw)).toBe(expected);
  });

  it('cleans every mock transcript into text without Arabic glyphs or Latin digits', () => {
    for (const raw of MOCK_RAW_TRANSCRIPTS) {
      const clean = negar.normalize(raw);
      expect(clean).not.toMatch(/[يك0-9]/u);
      expect(clean).not.toMatch(/ {2}/u);
    }
  });

  it('is idempotent', () => {
    for (const raw of MOCK_RAW_TRANSCRIPTS) {
      const once = negar.normalize(raw);
      expect(negar.normalize(once)).toBe(once);
    }
  });

  it('keeps Latin text and its punctuation untouched', () => {
    expect(negar.normalize('Hello, world?')).toBe('Hello, world?');
  });

  it('respects disabled options', () => {
    const raw = 'كتاب ها 12';
    expect(negar.normalize(raw, { fixDigits: false })).toBe(`کتاب${Z}ها 12`);
    expect(negar.normalize(raw, { fixHalfSpaces: false })).toBe('کتاب ها ۱۲');
    expect(
      negar.normalize(raw, {
        fixCharacters: false,
        fixHalfSpaces: false,
        fixDigits: false,
        fixPunctuation: false,
        fixSpacing: false,
      }),
    ).toBe(raw);
  });

  it('keeps line breaks but trims lines', () => {
    expect(negar.normalize('  سلام  \n\n\n\nخوبي ؟ ')).toBe('سلام\n\nخوبی؟');
  });
});
