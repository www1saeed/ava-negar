import type { Mark } from '../../core/domain';

/** The model reads 128 tokens at a time, two of which mark the start and the end. */
const WINDOW = 126;
/** Tokens two windows share: at the edge of a window the model lacks the context. */
const OVERLAP = 16;

/** The marks by the model's label; the marks of other languages count as their Persian ones. */
const LABELS: readonly Mark[] =
  // . , ? ？ ， 。 、 ・ । ؟ ، ; ። ፣ ፧
  ['', '.', '،', '؟', '؟', '،', '.', '،', '', '.', '؟', '،', '،', '.', '،', '؟'];

/** Label per token of one window (without the start and the end). */
export type Labels = (tokens: readonly number[]) => Promise<readonly number[]>;

/** The mark after each word. */
export async function markWords(
  words: readonly string[],
  tokenize: (word: string) => readonly number[],
  labels: Labels,
): Promise<Mark[]> {
  const marks = words.map((): Mark => '');
  const tokens: number[] = [];
  /** For the last token of a word: the word. */
  const ends = new Map<number, number>();
  words.forEach((word, i) => {
    tokens.push(...tokenize(word));
    ends.set(tokens.length - 1, i);
  });
  for (let start = 0; tokens.length; start += WINDOW - OVERLAP) {
    const end = Math.min(start + WINDOW, tokens.length);
    const last = end === tokens.length;
    const found = await labels(tokens.slice(start, end));
    // In what two windows share, each decides the half that is further from its edge.
    const from = start ? start + OVERLAP / 2 : 0;
    for (let i = from; i < (last ? end : end - OVERLAP / 2); i++) {
      const word = ends.get(i);
      if (word !== undefined) marks[word] = LABELS[found[i - start]] ?? '';
    }
    if (last) break;
  }
  return marks;
}
