import { insertAt, insertAtEnd, insertionPoint, rawPosition } from './insertion';

/** `|` marks the cursor, two of them a selection. */
function marked(text: string) {
  const start = text.indexOf('|');
  const end = text.lastIndexOf('|');
  return {
    text: text.replaceAll('|', ''),
    range: { start, end: end === start ? start : end - 1 },
  };
}

function dictate(where: string, piece: string): string {
  const { text, range } = marked(where);
  const point = insertionPoint(text, range);
  return (point ? insertAt(text, piece, point) : insertAtEnd(text, piece)).text;
}

describe('insertionPoint and insertAt', () => {
  it.each([
    ['between words', 'من | رفتم', 'من دیروز رفتم'],
    ['right after a word', 'من| رفتم', 'من دیروز رفتم'],
    ['right before a word', 'من |رفتم', 'من دیروز رفتم'],
    ['at the start', '|رفتم', 'دیروز رفتم'],
    ['in a word: after it, never through it', 'م|ن رفتم', 'من دیروز رفتم'],
    ['in a word with a half-space', 'می\u200c|روم خانه', 'می\u200cروم دیروز خانه'],
    ['before punctuation', 'رفتم|. آمدم', 'رفتم دیروز. آمدم'],
    ['in brackets', 'رفتم (|) آمدم', 'رفتم (دیروز) آمدم'],
    ['before a missing word', 'من |… رفتم', 'من دیروز … رفتم'],
    ['before an ellipsis', 'رفتم|… آمدم', 'رفتم دیروز… آمدم'],
    ['after a closing quote', '"سلام"| رفت', '"سلام" دیروز رفت'],
    ['before an opening quote', 'رفت |"سلام"', 'رفت دیروز "سلام"'],
    ['in quotes', 'گفت "|" رفت', 'گفت "دیروز" رفت'],
    ['on an empty line', 'رفتم\n|\nآمدم', 'رفتم\nدیروز\nآمدم'],
    ['over a selection', 'من |فردا| رفتم', 'من دیروز رفتم'],
    ['over a selection up to the end', 'من |فردا|', 'من دیروز'],
    ['at the end: a new line', 'رفتم|', 'رفتم\nدیروز'],
    ['in the last word: a new line', 'رف|تم', 'رفتم\nدیروز'],
    ['before the last line break', 'رفتم|\n', 'رفتم\n\nدیروز'],
    ['in an empty text', '|', 'دیروز'],
  ])('%s', (_, where, expected) => {
    expect(dictate(where, 'دیروز')).toBe(expected);
  });

  it('ignores a range that does not fit the text', () => {
    expect(insertionPoint('abc', { start: 2, end: 9 })).toBeNull();
    expect(insertionPoint('abc', null)).toBeNull();
  });

  it('says where the new text stands', () => {
    const { text, at } = insertAt('من رفتم', 'دیروز', { start: 2, end: 2 });
    expect(text.slice(at.start, at.end)).toBe('دیروز');
  });
});

describe('rawPosition', () => {
  it('finds the same place in the raw text over cleaned, added and removed words', () => {
    const raw = 'من كتاب مي روم خانه';
    const text = 'من کتاب می\u200cروم به خانه';
    const at = (word: string) => text.indexOf(word) + word.length;
    expect(raw.slice(0, rawPosition(raw, text, at('من')))).toBe('من');
    expect(raw.slice(0, rawPosition(raw, text, at('به')))).toBe('من كتاب مي روم');
    expect(rawPosition(raw, text, 0)).toBe(0);
    expect(rawPosition(raw, text, text.length)).toBe(raw.length);
    expect(rawPosition('', 'typed only', 5)).toBe(0);
  });

  it('stays close to the place in texts too long to line up', () => {
    const words = Array.from({ length: 1200 }, (_, i) => `w${i}`);
    const raw = words.join(' ');
    const text = words.map((w, i) => (i === 3 || i === 1190 ? 'x' : w)).join(' ');
    const wordsBefore = (word: string, editor: string) =>
      raw.slice(0, rawPosition(raw, editor, editor.indexOf(` ${word} `))).split(' ').length;
    expect(Math.abs(wordsBefore('w100', text) - 100)).toBeLessThan(3);
    // Exact outside of the changed part, however long the text is.
    const shorter = words.filter((_, i) => i < 600 || i > 650).join(' ');
    expect(wordsBefore('w1000', shorter)).toBe(1000);
  });
});
