import { FA_SHENAVA_115M_TRANSDUCER, FA_SHENAVA_KOOCHIK } from './asr-models';
import {
  combineHotwords,
  learnedHotwords,
  MAX_HOTWORDS,
  normalizeHotwords,
  supportsHotwords,
} from './hotwords';

describe('normalizeHotwords', () => {
  it('writes terms the way the recognizer spells them', () => {
    expect(normalizeHotwords('ذی‌حجه\nكتاب\r\nمسجدالحرام')).toEqual([
      'ذی حجه',
      'کتاب',
      'مسجدالحرام',
    ]);
  });

  it('drops empty, repeated and overlong lines and file syntax', () => {
    const long = 'ا'.repeat(61);
    expect(normalizeHotwords('  طواف  \n\nطواف\nغفار :3\nصفا/مروه\n' + long)).toEqual([
      'طواف',
      'غفار',
      'صفا مروه',
    ]);
  });

  it('removes vowel marks and caps the list', () => {
    expect(normalizeHotwords('مُحَمَّد\nCOVID ۱۹')).toEqual(['محمد']);
    const many = Array.from({ length: MAX_HOTWORDS + 5 }, (_, i) =>
      String.fromCharCode(0x0628 + (i % 18), 0x0628 + Math.floor(i / 18)),
    ).join('\n');
    expect(normalizeHotwords(many)).toHaveLength(MAX_HOTWORDS);
  });
});

describe('supportsHotwords', () => {
  it('is true only for a transducer with its BPE vocabulary', () => {
    expect(supportsHotwords(FA_SHENAVA_115M_TRANSDUCER)).toBe(true);
    expect(supportsHotwords(FA_SHENAVA_KOOCHIK)).toBe(false);
    const files = FA_SHENAVA_115M_TRANSDUCER.files.filter((f) => f.role !== 'bpeVocab');
    expect(supportsHotwords({ ...FA_SHENAVA_115M_TRANSDUCER, files })).toBe(false);
  });
});

describe('learned hotwords', () => {
  it('ranks learned words by use, then by age, without repeats', () => {
    const items = [
      { value: 'غربت', hits: 1, updatedAt: 1 },
      { value: 'طواف', hits: 3, updatedAt: 1 },
      { value: 'مسجد\u200cالحرام', hits: 1, updatedAt: 5 },
      { value: 'طواف', hits: 1, updatedAt: 9 },
    ];
    expect(learnedHotwords(items)).toEqual(['طواف', 'مسجد الحرام', 'غربت']);
  });

  it('puts the own list first and keeps the cap', () => {
    expect(combineHotwords(['غربت'], ['طواف', 'غربت'])).toEqual(['غربت', 'طواف']);
    const own = Array.from({ length: MAX_HOTWORDS }, (_, i) =>
      String.fromCharCode(0x0628 + (i % 18), 0x0628 + Math.floor(i / 18)),
    );
    expect(combineHotwords(own, ['طواف'])).toHaveLength(MAX_HOTWORDS);
    expect(combineHotwords(own, ['طواف'])).not.toContain('طواف');
  });

  it('a new ranking that keeps the same words gives the same list', () => {
    const before = learnedHotwords([
      { value: 'غربت', hits: 1, updatedAt: 1 },
      { value: 'طواف', hits: 1, updatedAt: 2 },
    ]);
    const after = learnedHotwords([
      { value: 'غربت', hits: 1, updatedAt: 3 }, // learned again: newer now
      { value: 'طواف', hits: 1, updatedAt: 2 },
    ]);
    expect(before).not.toEqual(after);
    expect(combineHotwords(['سعی'], before)).toEqual(combineHotwords(['سعی'], after));
  });

  it('the ranking still decides which learned words fit under the cap', () => {
    const own = Array.from({ length: MAX_HOTWORDS - 1 }, (_, i) =>
      String.fromCharCode(0x0628 + (i % 18), 0x0628 + Math.floor(i / 18)),
    );
    const ranked = learnedHotwords([
      { value: 'غربت', hits: 1, updatedAt: 1 },
      { value: 'طواف', hits: 5, updatedAt: 1 },
    ]);
    expect(combineHotwords(own, ranked).at(-1)).toBe('طواف');
  });
});
