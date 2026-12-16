export interface DiffToken {
  readonly text: string;
  /** `same`: in both; `added`: only in the cleaned text; `removed`: only in the raw text. */
  readonly kind: 'same' | 'added' | 'removed';
}

/** Word-level diff (LCS over whitespace-separated tokens). Inputs are short: O(n·m) is fine. */
export function diffWords(before: string, after: string): DiffToken[] {
  const a = before.split(/\s+/u).filter(Boolean);
  const b = after.split(/\s+/u).filter(Boolean);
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
