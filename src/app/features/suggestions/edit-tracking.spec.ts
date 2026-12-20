import { addQuiet, editedWords, shiftSpans, type Span, textEdit } from './edit-tracking';

const span = (start: number, end: number, kind: Span['kind'] = 'corrected'): Span => ({
  start,
  end,
  kind,
});

describe('edit tracking', () => {
  it('finds the changed region', () => {
    expect(textEdit('abc', 'abc')).toBeNull();
    expect(textEdit('سد تومان', 'صد تومان')).toEqual({ start: 0, oldEnd: 1, newEnd: 1 });
    expect(textEdit('ab', 'ab\ncd')).toEqual({ start: 2, oldEnd: 2, newEnd: 5 });
    expect(textEdit('aaa', 'aa')).toEqual({ start: 2, oldEnd: 3, newEnd: 2 });
  });

  it('moves later spans, keeps earlier ones and drops changed words', () => {
    const old = 'این موضوع و کتاب';
    const next = 'ببین این موضوع و کتاب';
    expect(shiftSpans([span(4, 9)], textEdit(old, next)!, next)).toEqual([span(9, 14)]);
    const typed = 'این موضوعی و کتاب';
    expect(shiftSpans([span(4, 9), span(12, 16)], textEdit(old, typed)!, typed)).toEqual([
      span(13, 17),
    ]);
  });

  it('keeps a gap when only its edge is edited, and drops it when it is typed over', () => {
    const old = 'سال … بود';
    const gap = span(4, 5, 'gap');
    for (const next of ['سال… بود', 'سال …بود', 'سالها … بود']) {
      const moved = next.indexOf('…');
      expect(shiftSpans([gap], textEdit(old, next)!, next)).toEqual([
        span(moved, moved + 1, 'gap'),
      ]);
    }
    expect(shiftSpans([gap], textEdit(old, 'سال ۱۹ بود')!, 'سال ۱۹ بود')).toEqual([]);
  });

  it('keeps a word when a new line or a space follows it, not when letters do', () => {
    const old = 'این موضوع';
    for (const next of [old + '\nکتاب', old + ' ']) {
      expect(shiftSpans([span(4, 9)], textEdit(old, next)!, next)).toEqual([span(4, 9)]);
    }
    expect(shiftSpans([span(4, 9)], textEdit(old, old + 'ها')!, old + 'ها')).toEqual([]);
  });

  it('widens an edit to whole words', () => {
    const words = (old: string, next: string) => editedWords(textEdit(old, next)!, next, old);
    expect(words('صد تومان', 'سد تومان')).toEqual({ start: 0, end: 2 });
    expect(words('سدا تومان', 'سد تومان')).toEqual({ start: 0, end: 2 });
    // Only spaces: no word changed, unless words are split or joined.
    expect(words('سد  تومان', 'سد تومان')).toBeNull();
    expect(words('سد', 'سد ')).toBeNull();
    expect(words('سدتومان', 'سد تومان')).toEqual({ start: 0, end: 8 });
    expect(words('سد تومان', 'سدتومان')).toEqual({ start: 0, end: 7 });
  });

  it('merges quiet spans and lets the user replace a correction', () => {
    expect(addQuiet([span(0, 2, 'quiet'), span(5, 9)], { start: 2, end: 6 })).toEqual([
      { start: 0, end: 6, kind: 'quiet' },
    ]);
  });
});
