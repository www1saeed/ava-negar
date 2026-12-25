export interface Piece {
  readonly text: string;
  readonly score: number;
  /** 1 = normal, 2 = unknown, 3 = control, 4 = user defined. */
  readonly type: number;
}

/** Reads the vocabulary of a SentencePiece unigram model (a protobuf, pieces are field 1). */
export function readPieces(bytes: Uint8Array): Piece[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  let at = 0;
  const varint = () => {
    let value = 0;
    let factor = 1;
    let byte: number;
    do {
      if (at >= bytes.length) throw new Error('Not a SentencePiece model');
      byte = bytes[at++];
      value += (byte & 127) * factor;
      factor *= 128;
    } while (byte & 128);
    return value;
  };
  const skip = (wire: number) => {
    if (wire === 0) varint();
    else if (wire === 1) at += 8;
    else if (wire === 2) {
      const length = varint(); // Moves `at` itself.
      at += length;
    } else if (wire === 5) at += 4;
    else throw new Error('Not a SentencePiece model');
  };
  const pieces: Piece[] = [];
  while (at < bytes.length) {
    const tag = varint();
    if (tag !== 10) {
      skip(tag & 7);
      continue;
    }
    const length = varint();
    const end = at + length;
    let [text, score, type] = ['', 0, 1];
    while (at < end) {
      const field = varint();
      if (field === 10) {
        const size = varint();
        text = decoder.decode(bytes.subarray(at, at + size));
        at += size;
      } else if (field === 21) {
        score = view.getFloat32(at, true);
        at += 4;
      } else if (field === 24) type = varint();
      else skip(field & 7);
    }
    pieces.push({ text, score, type });
  }
  return pieces;
}

/** Splits a word into the ids of the most likely pieces, as SentencePiece does. */
export function wordTokenizer(pieces: readonly Piece[]): (word: string) => number[] {
  const ids = new Map<string, number>();
  let longest = 0;
  let lowest = 0;
  let unknown = 0;
  pieces.forEach(({ text, score, type }, id) => {
    if (type === 2) unknown = id;
    if (type !== 1 && type !== 4) return;
    ids.set(text, id);
    longest = Math.max(longest, text.length);
    lowest = Math.min(lowest, score);
  });
  return (word) => {
    const text = `▁${word.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, '▁')}`;
    const best = new Array<number>(text.length + 1).fill(-Infinity);
    const from: number[] = [];
    const piece: number[] = [];
    best[0] = 0;
    const offer = (start: number, end: number, score: number, id: number) => {
      if (best[start] + score <= best[end]) return;
      best[end] = best[start] + score;
      from[end] = start;
      piece[end] = id;
    };
    for (let i = 0; i < text.length; i++) {
      if (best[i] === -Infinity) continue; // The second half of a surrogate pair.
      const one = text.codePointAt(i)! > 0xffff ? 2 : 1;
      let known = false;
      for (let end = i + 1; end <= Math.min(text.length, i + longest); end++) {
        const id = ids.get(text.slice(i, end));
        if (id === undefined) continue;
        if (end === i + one) known = true;
        offer(i, end, pieces[id].score, id);
      }
      if (!known) offer(i, i + one, lowest - 10, unknown);
    }
    const result: number[] = [];
    for (let end = text.length; end > 0; end = from[end]) {
      // Unknown characters in a row are one unknown piece.
      if (piece[end] !== unknown || result[0] !== unknown) result.unshift(piece[end]);
    }
    return result;
  };
}
