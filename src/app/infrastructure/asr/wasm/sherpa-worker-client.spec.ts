import type { AsrModelSpec } from 'capacitor-offline-asr';
import { ASR_MODEL_CATALOG } from '../asr-models';
import { type AsrWorker, SherpaWorkerClient } from './sherpa-worker-client';

const [KOOCHIK, RIZEH] = ASR_MODEL_CATALOG.map((e) => e.spec);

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
          m.type === 'load' ? { type: 'loaded' } : { type: 'result', text: `text ${m.id}` };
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

  it('transfers the samples and returns the text', async () => {
    const { worker, sent } = fakeWorker();
    const client = new SherpaWorkerClient(() => worker);
    const samples = new Float32Array(16);
    expect(await client.transcribe(samples)).toBe('text 1');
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
