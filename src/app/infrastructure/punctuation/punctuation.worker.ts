import * as ort from 'onnxruntime-web/wasm';
import { markWords } from './mark-words';
import type { PunctuationCall, PunctuationReply } from './onnx-punctuator';
import { readPieces, wordTokenizer } from './sentence-pieces';

/** SentencePiece ids of `<s>` and `</s>` in this model's vocabulary. */
const BOS = 1;
const EOS = 2;

let ready: ReturnType<typeof load> | undefined;

async function load({ model, vocabulary, wasm }: PunctuationCall) {
  ort.env.wasm.wasmPaths = { wasm };
  // Threads need cross-origin isolation, which GitHub Pages does not offer.
  ort.env.wasm.numThreads = 1;
  const tokenize = wordTokenizer(readPieces(new Uint8Array(await vocabulary.arrayBuffer())));
  const session = await ort.InferenceSession.create(new Uint8Array(await model.arrayBuffer()));
  return (words: readonly string[]) =>
    markWords(words, tokenize, async (tokens) => {
      const ids = BigInt64Array.from([BOS, ...tokens, EOS], BigInt);
      const input = new ort.Tensor('int64', ids, [1, ids.length]);
      const output = await session.run({ input_ids: input }, ['post_preds']);
      const labels = output['post_preds'].data as BigInt64Array;
      return Array.from(labels.subarray(1, tokens.length + 1), Number);
    });
}

addEventListener('message', async ({ data }: MessageEvent<PunctuationCall>) => {
  let reply: PunctuationReply;
  try {
    ready ??= load(data);
    reply = { id: data.id, marks: await (await ready)(data.words) };
  } catch (e) {
    reply = { id: data.id, error: String(e) };
  }
  postMessage(reply);
});
