import { diffWords } from './word-diff';

describe('diffWords', () => {
  it('marks changed words', () => {
    expect(diffWords('من مي روم', 'من می‌روم')).toEqual([
      { text: 'من', kind: 'same' },
      { text: 'مي', kind: 'removed' },
      { text: 'روم', kind: 'removed' },
      { text: 'می‌روم', kind: 'added' },
    ]);
  });

  it('handles empty input', () => {
    expect(diffWords('', '')).toEqual([]);
    expect(diffWords('', 'a')).toEqual([{ text: 'a', kind: 'added' }]);
  });

  it('diffs only the changed middle of a long text and gives up on two different texts', () => {
    const words = Array.from({ length: 6000 }, (_, i) => `w${i}`);
    const edited = [...words];
    edited[3000] = 'x';
    const diff = diffWords(words.join(' '), edited.join(' '));
    expect(diff.filter((t) => t.kind !== 'same')).toEqual([
      { text: 'w3000', kind: 'removed' },
      { text: 'x', kind: 'added' },
    ]);
    // Changes at both ends: too much for one table, so it is compared in pieces.
    const both = [...edited];
    both[0] = 'y';
    both.splice(5999, 1);
    both.splice(4000, 0, 'z');
    const pieces = diffWords(words.join(' '), both.join(' '));
    expect(pieces.filter((t) => t.kind !== 'same').map((t) => t.text)).toEqual([
      ...['w0', 'y', 'w3000', 'x', 'z', 'w5999'],
    ]);
    const kept = (kind: string) =>
      pieces
        .filter((t) => t.kind !== kind)
        .map((t) => t.text)
        .join(' ');
    expect(kept('added')).toBe(words.join(' '));
    expect(kept('removed')).toBe(both.join(' '));

    const other = Array.from({ length: 6000 }, (_, i) => `v${i}`);
    const replaced = diffWords(words.join(' '), other.join(' '));
    expect(replaced).toHaveLength(12000);
    expect(replaced[0]).toEqual({ text: 'w0', kind: 'removed' });
  });
});
