export interface DiffToken {
  readonly text: string;
  /** `same`: in both; `added`: only in the cleaned text; `removed`: only in the raw text. */
  readonly kind: 'same' | 'added' | 'removed';
}

/** Above this many cells the middle part is shown as replaced instead of diffed word by word. */
export const MAX_DIFF_CELLS = 1_000_000;

/**
 * Word-level diff (LCS over whitespace-separated tokens). The common start and end are matched
 * first, so an edit in a long text only diffs the changed middle; a middle too large for the LCS
 * table (MAX_DIFF_CELLS) is shown as removed and added, so typing never stalls.
 */
export function diffWords(before: string, after: string): DiffToken[] {
  const a = splitWords(before);
  const b = splitWords(after);
  const { head, tail } = commonEnds(a, b);
  const same = (t: string): DiffToken => ({ text: t, kind: 'same' });
  return [
    ...a.slice(0, head).map(same),
    ...diffMiddle(a.slice(head, a.length - tail), b.slice(head, b.length - tail)),
    ...a.slice(a.length - tail).map(same),
  ];
}

export const splitWords = (text: string) => text.split(/\s+/u).filter(Boolean);

/** How many words two texts share at the start and at the end. */
export function commonEnds(
  a: readonly string[],
  b: readonly string[],
): { head: number; tail: number } {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  ) {
    tail++;
  }
  return { head, tail };
}

function diffMiddle(a: string[], b: string[]): DiffToken[] {
  if ((a.length + 1) * (b.length + 1) > MAX_DIFF_CELLS) {
    return [
      ...a.map((text): DiffToken => ({ text, kind: 'removed' })),
      ...b.map((text): DiffToken => ({ text, kind: 'added' })),
    ];
  }
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ text: a[i++], kind: 'same' });
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      out.push({ text: a[i++], kind: 'removed' });
    } else {
      out.push({ text: b[j++], kind: 'added' });
    }
  }
  while (i < a.length) out.push({ text: a[i++], kind: 'removed' });
  while (j < b.length) out.push({ text: b[j++], kind: 'added' });
  return out;
}
