export interface DiffToken {
  readonly text: string;
  /** `same`: in both; `added`: only in the cleaned text; `removed`: only in the raw text. */
  readonly kind: 'same' | 'added' | 'removed';
}

/** Above this many cells the middle part is compared in pieces instead of as a whole. */
export const MAX_DIFF_CELLS = 1_000_000;

/**
 * Word-level diff (LCS over whitespace-separated tokens). The common start and end are matched
 * first, so an edit in a long text only diffs the changed middle. A middle too large for the LCS
 * table (MAX_DIFF_CELLS) is cut where both texts have the same rare words, or else compared from its
 * start on; two different texts are shown as removed and added. So typing never stalls.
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
    const cuts = anchors(a, b);
    if (cuts.length) return diffBetween(a, b, cuts);
    const start = sameStart(a, b);
    if (start) {
      const { tokens, i, j } = start;
      return tokens.concat(diffMiddle(a.slice(i), b.slice(j)));
    }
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

/**
 * For a text that repeats itself, so that nothing in it is rare: the comparison of a first part, up
 * to a word both have; null if there is none.
 */
function sameStart(a: string[], b: string[]) {
  const size = Math.floor(Math.sqrt(MAX_DIFF_CELLS)) - 1;
  const tokens = diffMiddle(a.slice(0, size), b.slice(0, size));
  let [i, j] = [0, 0];
  let best: { n: number; i: number; j: number } | null = null;
  for (const [n, { kind }] of tokens.entries()) {
    if (kind !== 'added') i++;
    if (kind !== 'removed') j++;
    // Near the end of the part, words may be missing their counterpart behind it.
    if (Math.max(i, j) > size * 0.75) break;
    if (kind === 'same') best = { n: n + 1, i, j };
  }
  return best && { tokens: tokens.slice(0, best.n), i: best.i, j: best.j };
}

type Pair = readonly [number, number];

function diffBetween(a: string[], b: string[], cuts: readonly Pair[]): DiffToken[] {
  const out: DiffToken[] = [];
  let [i, j] = [0, 0];
  for (const [x, y] of [...cuts, [a.length, b.length] as const]) {
    for (const token of diffMiddle(a.slice(i, x), b.slice(j, y))) out.push(token);
    if (x < a.length) out.push({ text: a[x], kind: 'same' });
    [i, j] = [x + 1, y + 1];
  }
  return out;
}

/**
 * Places that surely belong together: three words in a row that both texts have only once, in the
 * longest order that is the same in both.
 */
function anchors(a: readonly string[], b: readonly string[]): Pair[] {
  const inB = onlyOnce(b);
  const pairs: Pair[] = [];
  for (const [key, i] of onlyOnce(a)) {
    const j = inB.get(key);
    if (i >= 0 && j !== undefined && j >= 0) pairs.push([i, j]);
  }
  // Longest increasing run of places in `b`; `pairs` is in the order of `a`.
  const ends: number[] = [];
  const before = new Array<number>(pairs.length).fill(-1);
  pairs.forEach(([, j], k) => {
    let [low, high] = [0, ends.length];
    while (low < high) {
      const mid = (low + high) >> 1;
      if (pairs[ends[mid]][1] < j) low = mid + 1;
      else high = mid;
    }
    if (low) before[k] = ends[low - 1];
    ends[low] = k;
  });
  const run: Pair[] = [];
  for (let k = ends.at(-1) ?? -1; k >= 0; k = before[k]) run.push(pairs[k]);
  return run.reverse();
}

/** Where each three words in a row begin; -1 for those that come again. */
function onlyOnce(words: readonly string[]): Map<string, number> {
  const places = new Map<string, number>();
  for (let i = 0; i + 2 < words.length; i++) {
    const key = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    places.set(key, places.has(key) ? -1 : i);
  }
  return places;
}
