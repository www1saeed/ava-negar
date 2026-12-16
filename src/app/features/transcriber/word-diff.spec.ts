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
});
