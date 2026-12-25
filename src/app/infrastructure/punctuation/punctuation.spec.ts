import { addMarks, hasMarks } from '../../core/domain';
import { markWords } from './mark-words';
import { OnnxPunctuator, type PunctuationCall, type PunctuationReply } from './onnx-punctuator';
import { readPieces, wordTokenizer } from './sentence-pieces';

describe('readPieces', () => {
  it('reads text, score and type, and skips what else is in the file', () => {
    const score = [...new Uint8Array(new Float32Array([-2.5]).buffer)];
    const piece = [10, 2, 0xd8, 0xa2, 21, ...score, 24, 1];
    const file = new Uint8Array([10, piece.length, ...piece, 18, 2, 9, 9, 10, 3, 10, 1, 97]);
    expect(readPieces(file)).toEqual([
      { text: 'آ', score: -2.5, type: 1 },
      { text: 'a', score: 0, type: 1 },
    ]);
    expect(() => readPieces(new Uint8Array([10, 200]))).toThrow();
  });
});

describe('wordTokenizer', () => {
  const vocabulary = { '<unk>': 0, '▁': -3, '▁کتاب': -5, ها: -4, ه: -6, ا: -6, '▁کت': -4, اب: -4 };
  const pieces = Object.entries(vocabulary).map(([text, score], i) => ({
    text,
    score,
    type: i ? 1 : 2,
  }));

  it('takes the most likely pieces, and one unknown piece for unknown characters', () => {
    const tokenize = wordTokenizer(pieces);
    expect(tokenize('کتابها')).toEqual([2, 3]);
    expect(tokenize('قق😀ها')).toEqual([1, 0, 3]);
  });
});

describe('markWords', () => {
  it('has a mark for every word of a long text, each from the window that knows more', async () => {
    const words = Array.from({ length: 300 }, (_, i) => String(i));
    // Two tokens a word; a mark is wrong within 8 tokens of an edge inside the text.
    const marks = await markWords(
      words,
      (word) => [Number(word), Number(word)],
      async (tokens) =>
        tokens.map((word, i) => {
          const cutBefore = tokens[0] !== 0 && i < 8;
          const cutAfter = tokens.at(-1) !== 299 && i >= tokens.length - 8;
          return cutBefore || cutAfter ? 3 : word % 10 === 9 ? 1 : 0;
        }),
    );
    expect(marks).toEqual(words.map((_, i) => (i % 10 === 9 ? '.' : '')));
    expect(
      await markWords(
        [],
        () => [],
        async () => [],
      ),
    ).toEqual([]);
  });
});

describe('addMarks', () => {
  it('keeps spaces and lines, and knows a text that has marks', () => {
    expect(addMarks('سلام  خوبی\nبله', ['،', '؟', '.'])).toBe('سلام،  خوبی؟\nبله.');
    expect(addMarks('خوب است\nنه\nبله', ['', '', '،', '.'])).toBe('خوب است.\nنه.\nبله.');
    // No mark within a number, or between two.
    expect(addMarks('هزار و سیصد چهارصد نفر', ['', '،', '،', '', '.'])).toBe(
      'هزار و سیصد چهارصد نفر.',
    );
    expect(hasMarks('سلام، خوبی')).toBe(true);
    expect(hasMarks('سلام خوبی ۳.۵ کیلو')).toBe(false);
  });
});

describe('OnnxPunctuator', () => {
  function setup(
    answer: (call: PunctuationCall) => PunctuationReply | Error | null,
    loadRuntime = async () => undefined as void,
  ) {
    const download = vi.fn(async () => undefined);
    const workers: { terminate: ReturnType<typeof vi.fn> }[] = [];
    const punctuator = new OnnxPunctuator({
      prefs: {} as never,
      idleMs: 20,
      limitMs: { load: 30, word: 1 },
      files: {
        state: async () => ({ installed: true, bytesOnDevice: 1 }),
        download,
        remove: async () => undefined,
      },
      loadRuntime,
      open: async () => new Blob(),
      worker: () => {
        const listeners = new Map<string, (e: never) => void>();
        const worker = {
          addEventListener: (type: string, listener: (e: never) => void) =>
            void listeners.set(type, listener),
          postMessage: (call: PunctuationCall) =>
            queueMicrotask(() => {
              const data = answer(call);
              if (!data) return;
              if (data instanceof Error) listeners.get('error')!(data as never);
              else listeners.get('message')!({ data } as never);
            }),
          terminate: vi.fn(),
        };
        workers.push(worker);
        return worker;
      },
    });
    return { punctuator, workers, download };
  }

  it('marks a text, leaves one with marks alone, and frees the memory when idle', async () => {
    const { punctuator, workers } = setup(({ id, words }) => ({
      id,
      marks: words.map((_, i) => (i === words.length - 1 ? '.' : '')),
    }));
    expect(await punctuator.punctuate('خوب شد')).toBe('خوب شد.');
    expect(await punctuator.punctuate('خوب، شد')).toBe('خوب، شد');
    expect(await punctuator.punctuate(' ')).toBe(' ');
    expect(workers.length).toBe(1);
    await vi.waitFor(() => expect(workers[0].terminate).toHaveBeenCalled());
    expect(await punctuator.punctuate('خوب شد')).toBe('خوب شد.');
    expect(workers.length).toBe(2);
  });

  it('loads the runtime before the model, then tries it once', async () => {
    const offline = () => Promise.reject(new TypeError('offline'));
    const failing = setup(() => null, offline);
    await expect(failing.punctuator.download()).rejects.toThrow('offline');
    expect(failing.download).not.toHaveBeenCalled();
    const { punctuator, workers, download } = setup(({ id }) => ({ id, marks: [''] }));
    await punctuator.download();
    expect(download).toHaveBeenCalledTimes(1);
    expect(workers.length).toBe(1);
  });

  it('gives up on a worker that never answers', async () => {
    const { punctuator, workers } = setup(() => null);
    await expect(punctuator.punctuate('خوب شد')).rejects.toThrow('TIMEOUT');
    expect(workers[0].terminate).toHaveBeenCalled();
  });

  it('starts afresh after an error', async () => {
    let fail: PunctuationReply | Error | undefined = new Error('no memory');
    const { punctuator, workers } = setup(({ id }) => fail ?? { id, marks: ['؟'] });
    await expect(punctuator.punctuate('خوبی')).rejects.toThrow('no memory');
    fail = { id: 1, error: 'broken' };
    await expect(punctuator.punctuate('خوبی')).rejects.toThrow('broken');
    fail = undefined;
    expect(await punctuator.punctuate('خوبی')).toBe('خوبی؟');
    expect(workers.length).toBe(3);
  });
});
