import {
  addMarks,
  hasMarks,
  type Mark,
  type ModelProgressCallback,
  type Punctuator,
} from '../../core/domain';
import type { CatalogEntry } from '../asr/asr-models';
import { MODELS_DIR, OpfsSpeechModelManager } from '../asr/opfs-speech-model-manager';
import type { KeyValueStore } from '../platform/key-value-store';

const SOURCE =
  'https://huggingface.co/Younicorn/punct_cap_seg_47_language-ONNX/resolve/be65fcb2c4fd39e66f4993d8f0bdfb79e35de3bd';
const MODEL = 'model.int8.onnx';
const VOCABULARY = 'vocabulary.model';

/**
 * punct_cap_seg_47_language by 1-800-BAD-CODE (Apache-2.0), int8 version by Younicorn. On the Persian FLEURS sentences,
 * four in a row without their marks, it finds 9 of 10 sentence ends; 7 of 10 full stops it puts
 * are right, others often stand where the text has a comma. Of the commas it finds 4 of 10.
 */
export const PUNCTUATION_MODEL: CatalogEntry = {
  model: {
    id: 'punct-47-languages-int8',
    name: 'punct_cap_seg_47_language',
    sizeBytes: 59_889_204,
    license: 'Apache-2.0',
    commercialUse: true,
  },
  spec: {
    id: 'punct-47-languages-int8',
    type: 'nemo_ctc', // Not read: the speech engine never gets this model.
    files: [
      {
        role: 'model',
        fileName: MODEL,
        url: `${SOURCE}/onnx/punct_cap_seg_47lang_q8.onnx`,
        sha256: 'fa630cad87cdf398422aee51c66fda532b82dc8164d9653a588277a2ea98adcb',
        sizeBytes: 58_702_685,
      },
      {
        role: 'tokens',
        fileName: VOCABULARY,
        url: `${SOURCE}/spe_unigram_64k_lowercase_47lang.model`,
        sha256: '1bc15b6e5fd80dfac9999582ce3efcad2ac1f7cf4e0e9769b329f5de9ca5af47',
        sizeBytes: 1_186_519,
      },
    ],
  },
};

export interface PunctuationCall {
  readonly id: number;
  readonly words: readonly string[];
  readonly model: Blob;
  readonly vocabulary: Blob;
  /** Address of ONNX Runtime's WebAssembly file. */
  readonly wasm: string;
}

export type PunctuationReply =
  | { readonly id: number; readonly marks: readonly Mark[]; readonly error?: undefined }
  | { readonly id: number; readonly error: string };

/** The part of a Worker this adapter uses. */
export interface PunctuationWorker {
  postMessage(message: PunctuationCall): void;
  addEventListener(type: 'message', listener: (e: MessageEvent<PunctuationReply>) => void): void;
  addEventListener(type: 'error', listener: (e: Event) => void): void;
  terminate(): void;
}

export interface OnnxPunctuatorOptions {
  readonly prefs: KeyValueStore;
  readonly worker?: () => PunctuationWorker;
  readonly files?: Pick<OpfsSpeechModelManager, 'state' | 'download' | 'remove'>;
  readonly open?: (fileName: string) => Promise<Blob>;
  /** Fetches ONNX Runtime's WebAssembly file, so that it is at hand afterwards. */
  readonly loadRuntime?: (signal?: AbortSignal) => Promise<void>;
  /** How long the model stays in memory after its last text. */
  readonly idleMs?: number;
  /** How long a text may take: to load the model, and per word. */
  readonly limitMs?: { readonly load: number; readonly word: number };
}

/**
 * Punctuator with ONNX Runtime as WebAssembly in a worker, in the browser as in the Android app
 * (sherpa-onnx has no punctuation model for Persian). The model lies in the OPFS.
 */
export class OnnxPunctuator implements Punctuator {
  readonly sizeBytes = PUNCTUATION_MODEL.model.sizeBytes;
  readonly supported =
    OpfsSpeechModelManager.isSupported() &&
    typeof Worker === 'function' &&
    typeof WebAssembly === 'object';

  private readonly id = PUNCTUATION_MODEL.model.id;
  private readonly files: Pick<OpfsSpeechModelManager, 'state' | 'download' | 'remove'>;
  private readonly create: () => PunctuationWorker;
  private readonly open: (fileName: string) => Promise<Blob>;
  private readonly loadRuntime: (signal?: AbortSignal) => Promise<void>;
  private readonly idleMs: number;
  private readonly limitMs: { readonly load: number; readonly word: number };
  private worker?: PunctuationWorker;
  private readonly calls = new Map<
    number,
    { resolve: (marks: readonly Mark[]) => void; reject: (e: Error) => void }
  >();
  private nextId = 0;
  private idle?: ReturnType<typeof setTimeout>;

  constructor(options: OnnxPunctuatorOptions) {
    this.files =
      options.files ??
      new OpfsSpeechModelManager({ prefs: options.prefs, entry: () => PUNCTUATION_MODEL });
    this.create = options.worker ?? createWorker;
    this.open = options.open ?? openModelFile;
    this.loadRuntime = options.loadRuntime ?? loadRuntime;
    this.idleMs = options.idleMs ?? 60_000;
    // A PC needs 2 ms a word. The text waits for this, so a worker that hangs must not keep it.
    this.limitMs = options.limitMs ?? { load: 20_000, word: 10 };
  }

  async installed(): Promise<boolean> {
    return this.supported && (await this.files.state(this.id)).installed;
  }

  async download(onProgress?: ModelProgressCallback, signal?: AbortSignal): Promise<void> {
    // First, as the trial below has a time limit. This also puts it into the app's offline cache.
    await this.loadRuntime(signal);
    await this.files.download(this.id, onProgress, signal);
    // Tries it once.
    await this.marks(['سلام']);
  }

  async remove(): Promise<void> {
    this.stop(new Error('REMOVED'));
    await this.files.remove(this.id);
  }

  async punctuate(text: string): Promise<string> {
    const words = text.match(/\S+/gu);
    if (!words || hasMarks(text)) return text;
    return addMarks(text, await this.marks(words));
  }

  private async marks(words: readonly string[]): Promise<readonly Mark[]> {
    const [model, vocabulary] = await Promise.all([this.open(MODEL), this.open(VOCABULARY)]);
    const id = this.nextId++;
    const wasm = runtimeUrl();
    let limit: ReturnType<typeof setTimeout> | undefined;
    try {
      return await new Promise((resolve, reject) => {
        this.calls.set(id, { resolve, reject });
        clearTimeout(this.idle);
        const { load, word } = this.limitMs;
        limit = setTimeout(() => this.stop(new Error('TIMEOUT')), load + word * words.length);
        this.worker ??= this.start();
        this.worker.postMessage({ id, words, model, vocabulary, wasm });
      });
    } finally {
      clearTimeout(limit);
      this.calls.delete(id);
      clearTimeout(this.idle);
      if (!this.calls.size) this.idle = setTimeout(() => this.stop(), this.idleMs);
    }
  }

  private start(): PunctuationWorker {
    const worker = this.create();
    worker.addEventListener('message', ({ data }) => {
      const call = this.calls.get(data.id);
      if (data.error === undefined) return call?.resolve(data.marks);
      call?.reject(new Error(data.error));
      // It may have failed to load: the next text starts afresh.
      if (this.worker === worker) this.stop(new Error(data.error));
    });
    worker.addEventListener('error', (e) => {
      if (this.worker === worker) this.stop(new Error((e as ErrorEvent).message || 'WORKER'));
    });
    return worker;
  }

  stop(reason = new Error('STOPPED')): void {
    clearTimeout(this.idle);
    this.worker?.terminate();
    this.worker = undefined;
    for (const call of this.calls.values()) call.reject(reason);
  }
}

const runtimeUrl = () => new URL('onnxruntime/ort-wasm-simd-threaded.wasm', document.baseURI).href;

async function loadRuntime(signal?: AbortSignal): Promise<void> {
  const response = await fetch(runtimeUrl(), { signal });
  if (!response.ok) throw new Error(`DOWNLOAD_FAILED: runtime (HTTP ${response.status})`);
  await response.arrayBuffer();
}

function createWorker(): PunctuationWorker {
  return new Worker(new URL('./punctuation.worker', import.meta.url), {
    type: 'module',
    name: 'punctuation',
  }) as PunctuationWorker;
}

async function openModelFile(fileName: string): Promise<Blob> {
  const root = await navigator.storage.getDirectory();
  const dir = await (
    await root.getDirectoryHandle(MODELS_DIR)
  ).getDirectoryHandle(PUNCTUATION_MODEL.model.id);
  return (await dir.getFileHandle(fileName)).getFile();
}
