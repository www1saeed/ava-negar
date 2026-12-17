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

  it('diffs only the changed middle of a long text and gives up on a huge middle', () => {
    const words = Array.from({ length: 6000 }, (_, i) => `w${i}`);
    const edited = [...words];
    edited[3000] = 'x';
    const diff = diffWords(words.join(' '), edited.join(' '));
    expect(diff.filter((t) => t.kind !== 'same')).toEqual([
      { text: 'w3000', kind: 'removed' },
      { text: 'x', kind: 'added' },
    ]);
    const other = Array.from({ length: 6000 }, (_, i) => `v${i}`);
    const replaced = diffWords(words.join(' '), other.join(' '));
    expect(replaced).toHaveLength(12000);
    expect(replaced[0]).toEqual({ text: 'w0', kind: 'removed' });
  });
});
