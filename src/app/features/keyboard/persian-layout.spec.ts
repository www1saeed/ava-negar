import {
  PERSIAN_ROWS,
  persianCharFor,
  toggleDigits,
  toLatinDigits,
  toPersianDigits,
  ZWNJ,
} from './persian-layout';

describe('Persian layout (ISIRI 9147)', () => {
  it('maps physical keys to Persian letters', () => {
    const typed = ['KeyS', 'KeyG', 'KeyH', 'KeyL']
      .map((code) => persianCharFor(code, false))
      .join('');
    expect(typed).toBe('سلام');
    expect(persianCharFor('Semicolon', false)).toBe('ک');
    expect(persianCharFor('KeyD', false)).toBe('ی');
    expect(persianCharFor('KeyC', true)).toBe('ژ');
    expect(persianCharFor('Slash', true)).toBe('؟');
  });

  it('gives the half-space on Shift+Space and Shift+B', () => {
    expect(persianCharFor('Space', true)).toBe(ZWNJ);
    expect(persianCharFor('KeyB', true)).toBe(ZWNJ);
    expect(persianCharFor('Space', false)).toBeNull();
  });

  it('leaves keys outside the layout alone', () => {
    expect(persianCharFor('Enter', false)).toBeNull();
    expect(persianCharFor('F5', true)).toBeNull();
  });

  it('has every Persian letter on a key without Shift', () => {
    const normal = new Set(PERSIAN_ROWS.flat().map((k) => k.normal));
    for (const letter of 'ابپتثجچحخدذرزسشصضطظعغفقکگلمنوهی') expect(normal).toContain(letter);
    expect(PERSIAN_ROWS.flat().some((k) => k.shift === 'ژ')).toBe(true);
  });
});

describe('digits', () => {
  it('converts between Persian and Latin', () => {
    expect(toPersianDigits('1403/09/26')).toBe('۱۴۰۳/۰۹/۲۶');
    expect(toLatinDigits('۱۴۰۳ و ٢٠')).toBe('1403 و 20');
  });

  it('toggles: Latin digits become Persian, otherwise Persian become Latin', () => {
    expect(toggleDigits('12 و ۳')).toBe('۱۲ و ۳');
    expect(toggleDigits('۱۲')).toBe('12');
  });
});
