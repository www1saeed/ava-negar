import type { AsrModelSpec } from 'capacitor-offline-asr';

/** The part of `Worker` the client uses; replaced in tests. */
export interface AsrWorker {
  postMessage(message: unknown, transfer: Transferable[]): void;
  addEventListener(type: 'message', listener: (e: MessageEvent) => void): void;
  addEventListener(type: 'error', listener: (e: ErrorEvent) => void): void;
  terminate(): void;
}

export interface RecognizedPiece {
  readonly text: string;
  readonly tokens?: readonly string[];
  /** Where each token begins, in ms from the start of the piece; empty without them. */
  readonly times?: readonly number[];
}

interface WorkerReply {
  readonly id: number;
  readonly type: 'loaded' | 'result' | 'error';
  readonly text?: string;
  readonly tokens?: readonly string[];
  readonly times?: readonly number[];
  readonly message?: string;
}

/** The recognition worker in public/asr/, next to the sherpa-onnx files it loads. */
export function createSherpaWorker(): AsrWorker {
  return new Worker(new URL('asr/sherpa-worker.js', document.baseURI));
}

/**
 * Talks to public/asr/sherpa-worker.js: one request at a time, each answered by id.
 * Loads a model only when it differs from the one already in the worker.
 */
export class SherpaWorkerClient {
  private worker: AsrWorker | null = null;
  private nextId = 0;
  private readonly pending = new Map<number, (reply: WorkerReply) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private loaded: { readonly key: string; readonly done: Promise<void> } | null = null;

  constructor(private readonly createWorker: () => AsrWorker = createSherpaWorker) {}

  /** Loads the model into the worker (once per model, file set and hotword list). */
  load(spec: AsrModelSpec): Promise<void> {
    const hotwords = spec.hotwords ?? [];
    // The file set is part of it: hotwords become usable once their vocabulary has arrived.
    const files = spec.files.map((f) => f.fileName).join('|');
    const key = [spec.id, files, spec.hotwordsScore ?? '', ...hotwords].join('\n');
    if (this.loaded?.key !== key) {
      const done = this.request({
        type: 'load',
        modelId: spec.id,
        modelType: spec.type,
        language: spec.language,
        files: spec.files.map((f) => ({ role: f.role, fileName: f.fileName })),
        hotwords,
        hotwordsScore: spec.hotwordsScore,
      }).then(() => undefined);
      const loaded = { key, done };
      this.loaded = loaded;
      // A failed load is retried next time instead of being remembered.
      done.catch(() => {
        if (this.loaded === loaded) this.loaded = null;
      });
    }
    return this.loaded!.done;
  }

  /** Recognizes 16 kHz mono samples with the loaded model. The buffer is transferred. */
  async transcribe(samples: Float32Array): Promise<RecognizedPiece> {
    const reply = await this.request({ type: 'transcribe', samples }, [samples.buffer]);
    return { text: reply.text ?? '', tokens: reply.tokens, times: reply.times };
  }

  private request(message: object, transfer: Transferable[] = []): Promise<WorkerReply> {
    const run = () =>
      new Promise<WorkerReply>((resolve, reject) => {
        const id = ++this.nextId;
        this.pending.set(id, (reply) =>
          reply.type === 'error' ? reject(new Error(reply.message)) : resolve(reply),
        );
        this.ensureWorker().postMessage({ ...message, id }, transfer);
      });
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  private ensureWorker(): AsrWorker {
    if (this.worker) return this.worker;
    const worker = this.createWorker();
    worker.addEventListener('message', ({ data }: MessageEvent<WorkerReply>) => {
      const settle = this.pending.get(data.id);
      this.pending.delete(data.id);
      settle?.(data);
    });
    // The script itself failed (e.g. the engine files are missing): fail everything waiting and
    // start a fresh worker next time.
    worker.addEventListener('error', (e) => {
      const message = `The speech engine could not start${e.message ? `: ${e.message}` : '.'}`;
      for (const [id, settle] of this.pending) settle({ id, type: 'error', message });
      this.pending.clear();
      worker.terminate();
      this.worker = null;
      this.loaded = null;
    });
    this.worker = worker;
    return worker;
  }
}
