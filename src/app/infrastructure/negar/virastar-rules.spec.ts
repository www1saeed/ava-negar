import { fixPunctuation, fixSpacing, insertHalfSpaces } from './virastar-rules';

const Z = '‌';

describe('virastar rules', () => {
  describe('insertHalfSpaces', () => {
    it('joins می/نمی prefixes', () => {
      expect(insertHalfSpaces('می روم')).toBe(`می${Z}روم`);
      expect(insertHalfSpaces('(نمی دانم)')).toBe(`(نمی${Z}دانم)`);
    });

    it('does not touch می inside a word', () => {
      expect(insertHalfSpaces('تمیز می شود')).toBe(`تمیز می${Z}شود`);
      expect(insertHalfSpaces('سمی است')).toBe('سمی است');
    });

    it('joins ها/های/تر/ترین suffixes only at word end', () => {
      expect(insertHalfSpaces('کتاب های من')).toBe(`کتاب${Z}های من`);
      expect(insertHalfSpaces('بزرگ ترین')).toBe(`بزرگ${Z}ترین`);
      expect(insertHalfSpaces('سرد تر.')).toBe(`سرد${Z}تر.`);
      // «ترس» is a word on its own, not a suffix.
      expect(insertHalfSpaces('بزرگ ترس')).toBe('بزرگ ترس');
    });

    it('joins personal endings after silent ه', () => {
      expect(insertHalfSpaces('خسته ایم')).toBe(`خسته${Z}ایم`);
      expect(insertHalfSpaces('خانه ی ما')).toBe(`خانه${Z}ی ما`);
      expect(insertHalfSpaces('کتاب ام')).toBe('کتاب ام');
    });
  });

  describe('fixPunctuation', () => {
    it('maps Latin punctuation after Persian text and fixes spacing', () => {
      expect(fixPunctuation('سلام , خوبی ?')).toBe('سلام، خوبی؟');
      expect(fixPunctuation('اول،دوم؛سوم')).toBe('اول، دوم؛ سوم');
      expect(fixPunctuation('تمام شد.بعدی')).toBe('تمام شد. بعدی');
      expect(fixPunctuation('« سلام »')).toBe('«سلام»');
    });

    it('leaves Latin text alone', () => {
      expect(fixPunctuation('a, b; c?')).toBe('a, b; c?');
    });
  });

  it('fixSpacing collapses spaces and blank lines', () => {
    expect(fixSpacing(' a  \t b \n\n\n c ')).toBe('a b\n\nc');
  });
});
