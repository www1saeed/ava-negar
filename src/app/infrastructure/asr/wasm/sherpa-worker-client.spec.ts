import type { AsrModelSpec } from 'capacitor-offline-asr';
import { FA_SHENAVA_115M_TRANSDUCER, FA_SHENAVA_KOOCHIK, FA_SHENAVA_RIZEH } from '../asr-models';
import { type AsrWorker, SherpaWorkerClient } from './sherpa-worker-client';

const KOOCHIK = FA_SHENAVA_KOOCHIK;
const RIZEH = FA_SHENAVA_RIZEH;

interface Sent {
  readonly message: { id: number; type: string; modelId?: string; samples?: Float32Array };
  readonly transfer: Transferable[];
}

/** A worker that answers like public/asr/sherpa-worker.js, after a microtask. */
function fakeWorker(answer: (m: Sent['message']) => object = () => ({})) {
  const sent: Sent[] = [];
  const listeners: Record<string, ((e: unknown) => void)[]> = { message: [], error: [] };
  const worker: AsrWorker = {
    postMessage: (message, transfer) => {
      const m = message as Sent['message'];
      sent.push({ message: m, transfer });
      queueMicrotask(() => {
        const reply =
          m.type === 'load'
            ? { type: 'loaded' }
            : { type: 'result', text: `text ${m.id}`, tokens: [' text'], times: [40] };
        for (const l of listeners['message']) l({ data: { id: m.id, ...reply, ...answer(m) } });
      });
    },
    addEventListener: (type: string, listener: (e: never) => void) =>
      listeners[type].push(listener as (e: unknown) => void),
    terminate: vi.fn(),
  };
  const crash = (message: string) => listeners['error'].forEach((l) => l({ message }));
  return { worker, sent, crash };
}

describe('SherpaWorkerClient', () => {
  it('loads a model once and again only when the model changes', async () => {
    const { worker, sent } = fakeWorker();
    const client = new SherpaWorkerClient(() => worker);
    await client.load(KOOCHIK);
    await client.load(KOOCHIK);
    await client.load(RIZEH);
    expect(sent.map((s) => s.message.modelId)).toEqual([KOOCHIK.id, RIZEH.id]);
    expect(sent[0].message).toMatchObject({
      type: 'load',
      modelType: 'nemo_ctc',
      language: 'fa',
      files: [
        { role: 'model', fileName: 'model.int8.onnx' },
        { role: 'tokens', fileName: 'tokens.txt' },
      ],
    });
  });

  it('sends every transducer file with its role', async () => {
    const { worker, sent } = fakeWorker();
    await new SherpaWorkerClient(() => worker).load(FA_SHENAVA_115M_TRANSDUCER);
    expect(sent[0].message).toMatchObject({
      type: 'load',
      modelType: 'nemo_transducer',
      files: [
        { role: 'encoder', fileName: 'encoder.int8.onnx' },
        { role: 'decoder', fileName: 'decoder.onnx' },
        { role: 'joiner', fileName: 'joiner.onnx' },
        { role: 'tokens', fileName: 'tokens.txt' },
        { role: 'bpeVocab', fileName: 'bpe.vocab' },
      ],
      hotwords: [],
    });
  });

  it('reloads the same model when its hotwords change', async () => {
    const { worker, sent } = fakeWorker();
    const client = new SherpaWorkerClient(() => worker);
    const spec = FA_SHENAVA_115M_TRANSDUCER;
    await client.load(spec);
    await client.load({ ...spec, hotwords: ['طواف'], hotwordsScore: 4 });
    await client.load({ ...spec, hotwords: ['طواف'], hotwordsScore: 4 });
    await client.load({ ...spec, hotwords: ['طواف', 'غربت'], hotwordsScore: 4 });
    expect(sent.map((s) => (s.message as { hotwords?: string[] }).hotwords)).toEqual([
      [],
      ['طواف'],
      ['طواف', 'غربت'],
    ]);
    expect(sent[1].message).toMatchObject({ hotwordsScore: 4 });
  });

  it('reloads the same list once the vocabulary file is part of the spec', async () => {
    const { worker, sent } = fakeWorker();
    const client = new SherpaWorkerClient(() => worker);
    const spec = FA_SHENAVA_115M_TRANSDUCER;
    const plain = { ...spec, files: spec.files.filter((f) => f.role !== 'bpeVocab') };
    await client.load(plain);
    await client.load(plain);
    await client.load({ ...spec, hotwords: ['طواف'], hotwordsScore: 4 });
    expect(sent).toHaveLength(2);
  });

  it('transfers the samples and returns the text', async () => {
    const { worker, sent } = fakeWorker();
    const client = new SherpaWorkerClient(() => worker);
    const samples = new Float32Array(16);
    expect(await client.transcribe(samples)).toEqual({
      text: 'text 1',
      tokens: [' text'],
      times: [40],
    });
    expect(sent[0].transfer).toEqual([samples.buffer]);
  });

  it('retries a failed load instead of remembering the failure', async () => {
    let fail = true;
    const { worker, sent } = fakeWorker((m) =>
      m.type === 'load' && fail ? { type: 'error', message: 'NotFoundError' } : {},
    );
    const client = new SherpaWorkerClient(() => worker);
    await expect(client.load(KOOCHIK)).rejects.toThrow('NotFoundError');
    fail = false;
    await client.load(KOOCHIK);
    expect(sent.length).toBe(2);
  });

  it('fails waiting requests when the worker script crashes, then starts a fresh worker', async () => {
    const first = fakeWorker();
    const second = fakeWorker();
    const factory = vi.fn<() => AsrWorker>().mockReturnValueOnce(first.worker);
    factory.mockReturnValueOnce(second.worker);
    first.worker.postMessage = () => queueMicrotask(() => first.crash('importScripts failed'));
    const client = new SherpaWorkerClient(factory);

    await expect(client.load(KOOCHIK as AsrModelSpec)).rejects.toThrow(
      'The speech engine could not start: importScripts failed',
    );
    expect(first.worker.terminate).toHaveBeenCalled();
    await client.load(KOOCHIK);
    expect(factory).toHaveBeenCalledTimes(2);
  });
});
