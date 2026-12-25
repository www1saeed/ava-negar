import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { DownloadCancelledError } from '../../core/domain';
import { memoryStore } from '../platform/key-value-store';
import { ASR_MODEL_CATALOG, type CatalogEntry, RETIRED_ASR_MODELS } from './asr-models';
import { ACTIVE_MODEL_KEY } from './catalog-model-manager';
import { MockSpeechToTextAdapter } from './mock-speech-to-text.adapter';
import {
  COMPLETE_MARKER,
  MODELS_DIR,
  OpfsSpeechModelManager,
  type OpfsSpeechModelOptions,
} from './opfs-speech-model-manager';

// --- A minimal in-memory OPFS (jsdom has none) -------------------------------------------------

const notFound = () => new DOMException('not found', 'NotFoundError');

class FakeFileHandle {
  /** Set to make every write fail, e.g. with a full quota. */
  static writeError: Error | null = null;
  data: Uint8Array<ArrayBuffer> = new Uint8Array();
  async getFile(): Promise<Blob> {
    return new Blob([this.data]);
  }
  async createWritable() {
    const chunks: Uint8Array[] = [];
    return {
      write: async (chunk: Uint8Array | string) => {
        if (FakeFileHandle.writeError) throw FakeFileHandle.writeError;
        chunks.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk);
      },
      close: async () => {
        this.data = concat(chunks);
      },
      abort: async () => undefined,
    };
  }
}

class FakeDir {
  readonly entries = new Map<string, FakeDir | FakeFileHandle>();
  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FakeDir> {
    let entry = this.entries.get(name);
    if (!entry) {
      if (!options?.create) throw notFound();
      entry = new FakeDir();
      this.entries.set(name, entry);
    }
    return entry as FakeDir;
  }
  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FakeFileHandle> {
    let entry = this.entries.get(name);
    if (!entry) {
      if (!options?.create) throw notFound();
      entry = new FakeFileHandle();
      this.entries.set(name, entry);
    }
    return entry as FakeFileHandle;
  }
  async removeEntry(name: string): Promise<void> {
    if (!this.entries.delete(name)) throw notFound();
  }
}

function concat(chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

// --- A tiny test model under a real catalog id -------------------------------------------------

const encode = (text: string) => new TextEncoder().encode(text);
const MODEL_BYTES = encode('pretend this is an onnx model');
const TOKENS_BYTES = encode('<blk> 0\nسلام 1\n');
const ID = ASR_MODEL_CATALOG[0].model.id;

const TEST_ENTRY: CatalogEntry = {
  model: { ...ASR_MODEL_CATALOG[0].model, sizeBytes: MODEL_BYTES.length + TOKENS_BYTES.length },
  spec: {
    id: ID,
    type: 'nemo_ctc',
    language: 'fa',
    files: [
      {
        role: 'model',
        fileName: 'model.int8.onnx',
        url: 'https://example.test/model.int8.onnx',
        sha256: bytesToHex(sha256(MODEL_BYTES)),
        sizeBytes: MODEL_BYTES.length,
      },
      {
        role: 'tokens',
        fileName: 'tokens.txt',
        url: 'https://example.test/tokens.txt',
        sha256: bytesToHex(sha256(TOKENS_BYTES)),
        sizeBytes: TOKENS_BYTES.length,
      },
    ],
  },
};

/** A stream that delivers the bytes in two chunks, like a network response. */
function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  const mid = Math.floor(bytes.length / 2);
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, mid));
      controller.enqueue(bytes.slice(mid));
      controller.close();
    },
  });
}

const VOCAB_BYTES = encode('<unk>\t0\n▁سلام\t-1\n');
const VOCAB_FILE = {
  role: 'bpeVocab' as const,
  fileName: 'bpe.vocab',
  url: 'https://example.test/bpe.vocab',
  sha256: bytesToHex(sha256(VOCAB_BYTES)),
  sizeBytes: VOCAB_BYTES.length,
};
/** The test model with the optional hotwords vocabulary. */
const VOCAB_ENTRY: CatalogEntry = {
  model: { ...TEST_ENTRY.model, sizeBytes: TEST_ENTRY.model.sizeBytes + VOCAB_BYTES.length },
  spec: { ...TEST_ENTRY.spec, files: [...TEST_ENTRY.spec.files, VOCAB_FILE] },
};

const BODIES: Record<string, Uint8Array> = {
  'https://example.test/model.int8.onnx': MODEL_BYTES,
  'https://example.test/tokens.txt': TOKENS_BYTES,
  'https://example.test/bpe.vocab': VOCAB_BYTES,
};

function fakeFile(name: string, bytes: Uint8Array): File {
  return { name, size: bytes.length, stream: () => streamOf(bytes) } as unknown as File;
}

/** A Web Locks stand-in that several managers (tabs) share; a signal ends the wait, as there. */
function sharedLock() {
  const tails = new Map<string, Promise<unknown>>();
  return <T>(name: string, task: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    const turn = tails.get(name) ?? Promise.resolve();
    const aborted = new Promise<never>((_, reject) =>
      signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
        once: true,
      }),
    );
    const run = Promise.race([
      turn.then(
        () => undefined,
        () => undefined,
      ),
      aborted,
    ]).then(task);
    // An aborted wait gives up its turn, but the holder before it still holds the lock.
    tails.set(name, Promise.allSettled([turn, run]));
    return run;
  };
}

function setup(overrides: Partial<OpfsSpeechModelOptions> = {}, root = new FakeDir()) {
  const fetchFn = vi.fn(async (url: string | URL | Request) => {
    const body = BODIES[String(url)];
    return body
      ? ({
          ok: true,
          status: 200,
          body: streamOf(body),
          arrayBuffer: async () => body.slice().buffer,
        } as unknown as Response)
      : ({ ok: false, status: 404, body: null } as unknown as Response);
  });
  const manager = new OpfsSpeechModelManager({
    prefs: memoryStore(),
    root: async () => root as unknown as FileSystemDirectoryHandle,
    fetch: fetchFn as unknown as typeof fetch,
    freeBytes: async () => null,
    persist: async () => true,
    pickFiles: async () => null,
    entry: (id) => {
      if (id !== ID) throw new Error(`Unknown speech model: ${id}`);
      return TEST_ENTRY;
    },
    ...overrides,
  });
  const modelFolder = () =>
    (root.entries.get(MODELS_DIR) as FakeDir | undefined)?.entries.get(ID) as FakeDir | undefined;
  return { manager, root, fetchFn, modelFolder };
}

describe('OpfsSpeechModelManager optional files', () => {
  const withVocab = { entry: () => VOCAB_ENTRY };

  it('a model installed without the vocabulary stays installed and gets it later', async () => {
    const root = new FakeDir();
    await setup({}, root).manager.download(ID); // installed before the vocabulary existed
    const { manager, fetchFn, modelFolder } = setup(withVocab, root);
    expect((await manager.state(ID)).installed).toBe(true);

    await manager.completeOptionalFiles(ID);
    const stored = (modelFolder()!.entries.get('bpe.vocab') as FakeFileHandle).data;
    expect([...stored]).toEqual([...VOCAB_BYTES]);
    expect(fetchFn).toHaveBeenCalledTimes(1);

    await manager.completeOptionalFiles(ID); // already there: no second download
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('refuses a damaged vocabulary and writes nothing', async () => {
    const root = new FakeDir();
    await setup({}, root).manager.download(ID);
    const damaged = { ...VOCAB_FILE, sha256: '0'.repeat(64) };
    const { manager, modelFolder } = setup(
      {
        entry: () => ({
          ...VOCAB_ENTRY,
          spec: { ...VOCAB_ENTRY.spec, files: [...TEST_ENTRY.spec.files, damaged] },
        }),
      },
      root,
    );
    await expect(manager.completeOptionalFiles(ID)).rejects.toThrow('CHECKSUM_MISMATCH');
    expect(modelFolder()!.entries.has('bpe.vocab')).toBe(false);
  });

  it('a damaged vocabulary turns only hotwords off and is repaired', async () => {
    const root = new FakeDir();
    await setup({}, root).manager.download(ID);
    const { manager, modelFolder } = setup(withVocab, root);
    const folder = modelFolder()!;
    const damaged = await folder.getFileHandle('bpe.vocab', { create: true }); // empty file
    expect((await manager.state(ID)).installed).toBe(true);
    expect(await manager.hasOptionalFiles(ID)).toBe(false);

    await manager.completeOptionalFiles(ID);
    expect([...damaged.data]).toEqual([...VOCAB_BYTES]);
    expect(await manager.hasOptionalFiles(ID)).toBe(true);
  });

  it('a failed write leaves no vocabulary file behind and can be repeated', async () => {
    const root = new FakeDir();
    await setup({}, root).manager.download(ID);
    const { manager, modelFolder } = setup(withVocab, root);
    FakeFileHandle.writeError = new DOMException('full', 'QuotaExceededError');
    await expect(manager.completeOptionalFiles(ID)).rejects.toThrow('full');
    expect(modelFolder()!.entries.has('bpe.vocab')).toBe(false);
    expect((await manager.state(ID)).installed).toBe(true);

    FakeFileHandle.writeError = null;
    await manager.completeOptionalFiles(ID);
    expect(await manager.hasOptionalFiles(ID)).toBe(true);
  });

  it('gives up a stalled vocabulary request at its deadline', async () => {
    const root = new FakeDir();
    await setup({}, root).manager.download(ID);
    const stalled = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)),
        ),
    );
    const { manager } = setup(
      { ...withVocab, fetch: stalled as unknown as typeof fetch, optionalFileTimeoutMs: 20 },
      root,
    );
    await expect(manager.completeOptionalFiles(ID)).rejects.toThrow();
    expect(stalled).toHaveBeenCalledTimes(1);
    // The lock is free again: the model can still be removed.
    await manager.remove(ID);
    expect((await manager.state(ID)).installed).toBe(false);
  });

  it('does nothing for a model that is not installed', async () => {
    const { manager, fetchFn } = setup(withVocab);
    await manager.completeOptionalFiles(ID);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('installs the model when only the optional vocabulary fails to download', async () => {
    const { manager, fetchFn, modelFolder } = setup(withVocab);
    const ok = fetchFn.getMockImplementation()!;
    fetchFn.mockImplementation(async (url) =>
      String(url).endsWith('bpe.vocab')
        ? ({ ok: false, status: 503, body: null } as unknown as Response)
        : ok(url),
    );
    await manager.download(ID);
    expect((await manager.state(ID)).installed).toBe(true);
    expect(modelFolder()!.entries.has('bpe.vocab')).toBe(false);
    expect(await manager.hasOptionalFiles(ID)).toBe(false);
  });

  it('a required file that fails still fails the download', async () => {
    const { manager, fetchFn } = setup(withVocab);
    const ok = fetchFn.getMockImplementation()!;
    fetchFn.mockImplementation(async (url) =>
      String(url).endsWith('tokens.txt')
        ? ({ ok: false, status: 503, body: null } as unknown as Response)
        : ok(url),
    );
    await expect(manager.download(ID)).rejects.toThrow('DOWNLOAD_FAILED');
    expect((await manager.state(ID)).installed).toBe(false);
  });

  it('imports a folder whose vocabulary is another one, leaving it out', async () => {
    const other = encode('another vocabulary of the wrong size');
    const sameSize = new Uint8Array(VOCAB_BYTES.length).fill(65); // right size, wrong content
    for (const vocab of [other, sameSize]) {
      const picked = [
        fakeFile('model.int8.onnx', MODEL_BYTES),
        fakeFile('tokens.txt', TOKENS_BYTES),
        fakeFile('bpe.vocab', vocab),
      ];
      const { manager, modelFolder } = setup({ ...withVocab, pickFiles: async () => picked });
      expect(await manager.importFromFolder(ID)).toBe(true);
      expect((await manager.state(ID)).installed).toBe(true);
      expect(modelFolder()!.entries.has('bpe.vocab')).toBe(false);
    }
  });

  it('imports a folder without the optional file', async () => {
    const picked = [fakeFile('model.int8.onnx', MODEL_BYTES), fakeFile('tokens.txt', TOKENS_BYTES)];
    const { manager, modelFolder } = setup({ ...withVocab, pickFiles: async () => picked });
    expect(await manager.importFromFolder(ID)).toBe(true);
    expect((await manager.state(ID)).installed).toBe(true);
    expect(modelFolder()!.entries.has('bpe.vocab')).toBe(false);
  });
});

describe('OpfsSpeechModelManager', () => {
  afterEach(() => {
    FakeFileHandle.writeError = null;
  });

  it('does not wait for the answer whether it may store the model for good', async () => {
    const { manager } = setup({ persist: () => new Promise(() => undefined) });
    await manager.download(ID);
    expect((await manager.state(ID)).installed).toBe(true);
  });

  it('starts without any model on the device', async () => {
    const { manager } = setup();
    expect(await manager.state(ID)).toEqual({ installed: false, bytesOnDevice: 0 });
  });

  async function withReplacedModel(
    successorInstalled: boolean,
    chosen?: string,
    chosenInstalled = false,
    restoreOptions?: Parameters<OpfsSpeechModelManager['restore']>[0],
  ) {
    const root = new FakeDir();
    const models = await root.getDirectoryHandle(MODELS_DIR, { create: true });
    const [{ model, successor }] = RETIRED_ASR_MODELS;
    const replaced = model.id;
    const folder = await models.getDirectoryHandle(replaced, { create: true });
    await folder.getFileHandle('a.onnx', { create: true });
    await models.getDirectoryHandle(ID, { create: true });
    const prefs = memoryStore();
    if (chosen) await prefs.set(ACTIVE_MODEL_KEY, chosen);
    const { manager } = setup({ prefs }, root);
    vi.spyOn(manager, 'state').mockImplementation(async (id) => {
      const installed =
        id === replaced ||
        (id === successor && successorInstalled) ||
        (id === chosen && chosenInstalled);
      return { installed, bytesOnDevice: installed ? 1 : 0 };
    });
    await manager.restore(restoreOptions);
    return { manager, models, replaced };
  }

  it('deletes the folder of a replaced model once its successor is installed', async () => {
    const { models, replaced } = await withReplacedModel(true);
    await vi.waitFor(() => expect(models.entries.has(replaced)).toBe(false));
    expect(models.entries.has(ID)).toBe(true);
  });

  it('keeps the folder of a replaced model while it stands in for its successor', async () => {
    const { manager, models, replaced } = await withReplacedModel(false);
    expect(manager.engineModelId()).toBe(replaced);
    await new Promise((resolve) => setTimeout(resolve));
    expect(models.entries.has(replaced)).toBe(true);
  });

  it('deletes the folder of a replaced model when another installed model is chosen', async () => {
    const other = ASR_MODEL_CATALOG[1].model.id;
    const { manager, models, replaced } = await withReplacedModel(false, other, true);
    expect(manager.engineModelId()).toBe(other);
    await vi.waitFor(() => expect(models.entries.has(replaced)).toBe(false));
  });

  it('keeps the folder of a replaced model while the chosen model is not installed either', async () => {
    const other = ASR_MODEL_CATALOG[1].model.id;
    const { models, replaced } = await withReplacedModel(false, other);
    await new Promise((resolve) => setTimeout(resolve));
    expect(models.entries.has(replaced)).toBe(true);
  });

  it('can retain the replaced model for a recorder in another page until its successor is installed', async () => {
    const other = ASR_MODEL_CATALOG[1].model.id;
    const restoreOptions = { retainUntilSuccessorInstalled: true };
    const pending = await withReplacedModel(false, other, true, restoreOptions);
    await new Promise((resolve) => setTimeout(resolve));
    expect(pending.models.entries.has(pending.replaced)).toBe(true);

    const installed = await withReplacedModel(true, other, true, restoreOptions);
    await vi.waitFor(() => expect(installed.models.entries.has(installed.replaced)).toBe(false));
  });

  it('downloads, verifies and marks the model as installed', async () => {
    const { manager, modelFolder } = setup();
    const progress = vi.fn();
    await manager.download(ID, progress);

    expect(await manager.state(ID)).toEqual({
      installed: true,
      bytesOnDevice: TEST_ENTRY.model.sizeBytes,
    });
    const stored = (modelFolder()!.entries.get('model.int8.onnx') as FakeFileHandle).data;
    expect([...stored]).toEqual([...MODEL_BYTES]);
    expect(modelFolder()!.entries.has(COMPLETE_MARKER)).toBe(true);
    const percents = progress.mock.calls.map(([p]) => p as number);
    expect(percents[0]).toBe(0);
    expect(percents.at(-1)).toBe(100);
    expect([...percents].sort((a, b) => a - b)).toEqual(percents);
  });

  it('rejects a corrupted file and leaves nothing behind', async () => {
    const { manager, fetchFn, modelFolder } = setup();
    fetchFn.mockImplementationOnce(
      async () => ({ ok: true, status: 200, body: streamOf(encode('tampered')) }) as Response,
    );
    await expect(manager.download(ID)).rejects.toThrow('CHECKSUM_MISMATCH: model.int8.onnx');
    expect(modelFolder()).toBeUndefined();
    expect((await manager.state(ID)).installed).toBe(false);
  });

  it('says that the download failed when the network is away', async () => {
    const { manager, fetchFn } = setup();
    fetchFn.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(manager.download(ID)).rejects.toThrow('DOWNLOAD_FAILED: Failed to fetch');
  });

  it('stops a cancelled download mid-stream and leaves nothing behind', async () => {
    const { manager, fetchFn, modelFolder } = setup();
    const abort = new AbortController();
    // A stream that hands over half the file, then waits for the network forever.
    fetchFn.mockImplementationOnce(async (_url, init?: RequestInit) => {
      expect(init?.signal).toBe(abort.signal);
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(MODEL_BYTES.slice(0, 4));
        },
      });
      return { ok: true, status: 200, body } as unknown as Response;
    });
    const progress = vi.fn((percent: number) => {
      if (percent > 0) abort.abort();
    });
    const done = manager.download(ID, progress, abort.signal);
    await expect(done).rejects.toBeInstanceOf(DownloadCancelledError);
    expect(modelFolder()).toBeUndefined();
    expect(await manager.state(ID)).toEqual({ installed: false, bytesOnDevice: 0 });
    // Nothing is stuck: a new download works.
    await manager.download(ID);
    expect((await manager.state(ID)).installed).toBe(true);
  });

  it('cancels while another tab holds the lock, whatever that tab then does', async () => {
    const root = new FakeDir();
    const lock = sharedLock();
    const other = setup({ lock }, root);
    const mine = setup({ lock }, root);
    let release: () => void = () => undefined;
    const held = lock(`ava-negar:model:${ID}`, () => new Promise<void>((r) => (release = r)));
    const abort = new AbortController();
    const done = mine.manager.download(ID, undefined, abort.signal);
    abort.abort();
    await expect(done).rejects.toBeInstanceOf(DownloadCancelledError);
    expect(mine.fetchFn).not.toHaveBeenCalled();
    release();
    await held;
    await other.manager.download(ID);
    expect((await mine.manager.state(ID)).installed).toBe(true);
  });

  it('does not install a model cancelled after its last byte', async () => {
    const { manager, modelFolder } = setup();
    const abort = new AbortController();
    const progress = (percent: number) => {
      if (percent >= 100) abort.abort();
    };
    await expect(manager.download(ID, progress, abort.signal)).rejects.toBeInstanceOf(
      DownloadCancelledError,
    );
    expect(modelFolder()).toBeUndefined();
    expect((await manager.state(ID)).installed).toBe(false);
  });

  it('does not start a download that was cancelled before', async () => {
    const { manager, fetchFn } = setup();
    const abort = new AbortController();
    abort.abort();
    await expect(manager.download(ID, undefined, abort.signal)).rejects.toBeInstanceOf(
      DownloadCancelledError,
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports a failed request and leaves nothing behind', async () => {
    const { manager, fetchFn, modelFolder } = setup();
    fetchFn.mockImplementationOnce(
      async () => ({ ok: false, status: 503, body: null }) as unknown as Response,
    );
    await expect(manager.download(ID)).rejects.toThrow(
      'DOWNLOAD_FAILED: model.int8.onnx (HTTP 503)',
    );
    expect(modelFolder()).toBeUndefined();
  });

  it('refuses to start when the browser grants too little space', async () => {
    const { manager, fetchFn } = setup({ freeBytes: async () => 10 });
    await expect(manager.download(ID)).rejects.toThrow('NO_SPACE');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('does not count a model without the completion marker', async () => {
    const { manager, modelFolder } = setup();
    await manager.download(ID);
    await modelFolder()!.removeEntry(COMPLETE_MARKER);
    expect(await manager.state(ID)).toEqual({
      installed: false,
      bytesOnDevice: TEST_ENTRY.model.sizeBytes,
    });
  });

  it('imports the files from a picked folder, offline', async () => {
    const { manager, fetchFn } = setup({
      pickFiles: async () => [
        fakeFile('README.md', encode('docs')),
        fakeFile('tokens.txt', TOKENS_BYTES),
        fakeFile('model.int8.onnx', MODEL_BYTES),
        fakeFile('model.int8.onnx', encode('a copy in a sub-folder is ignored')),
      ],
    });
    expect(await manager.importFromFolder(ID)).toBe(true);
    expect((await manager.state(ID)).installed).toBe(true);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reports a cancelled picker and missing files', async () => {
    const cancelled = setup();
    expect(await cancelled.manager.importFromFolder(ID)).toBe(false);

    const incomplete = setup({ pickFiles: async () => [fakeFile('tokens.txt', TOKENS_BYTES)] });
    await expect(incomplete.manager.importFromFolder(ID)).rejects.toThrow(
      'MISSING_FILES: model.int8.onnx',
    );
    expect(incomplete.modelFolder()).toBeUndefined();
  });

  it('removes an installed model, and removing twice is harmless', async () => {
    const { manager } = setup();
    await manager.download(ID);
    await manager.remove(ID);
    await manager.remove(ID);
    expect(await manager.state(ID)).toEqual({ installed: false, bytesOnDevice: 0 });
  });

  it('lets two tabs download the same model one after the other, without clobbering', async () => {
    const root = new FakeDir();
    const lock = sharedLock();
    const tabA = setup({ lock }, root);
    const tabB = setup({ lock }, root);
    await Promise.all([tabA.manager.download(ID), tabB.manager.download(ID)]);

    expect((await tabA.manager.state(ID)).installed).toBe(true);
    // The second tab found the model installed after waiting for the lock: no second download.
    expect(tabA.fetchFn.mock.calls.length + tabB.fetchFn.mock.calls.length).toBe(2);
  });

  it('does not delete a model while another tab installs it', async () => {
    const root = new FakeDir();
    const lock = sharedLock();
    const tabA = setup({ lock }, root);
    const tabB = setup({ lock }, root);
    const installing = tabA.manager.download(ID);
    const removing = tabB.manager.remove(ID);
    await Promise.all([installing, removing]);
    // The delete waited for the install and then removed the finished model cleanly.
    expect(await tabA.manager.state(ID)).toEqual({ installed: false, bytesOnDevice: 0 });
  });

  it('refuses an imported file of the wrong size before writing anything', async () => {
    const { manager, root } = setup({
      pickFiles: async () => [
        fakeFile('model.int8.onnx', encode('a much larger file with the expected name ...')),
        fakeFile('tokens.txt', TOKENS_BYTES),
      ],
    });
    await expect(manager.importFromFolder(ID)).rejects.toThrow(
      'CHECKSUM_MISMATCH: model.int8.onnx',
    );
    expect(root.entries.size).toBe(0);
  });

  it('stops a stream that grows past the expected size and releases it', async () => {
    const { manager, fetchFn, modelFolder } = setup();
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull: (controller) => controller.enqueue(new Uint8Array(16)),
      cancel: () => {
        cancelled = true;
      },
    });
    fetchFn.mockImplementationOnce(
      async () => ({ ok: true, status: 200, body: endless }) as Response,
    );
    await expect(manager.download(ID)).rejects.toThrow('CHECKSUM_MISMATCH: model.int8.onnx');
    expect(cancelled).toBe(true);
    expect(modelFolder()).toBeUndefined();
  });

  it('rejects a stream that ends too early', async () => {
    const { manager, fetchFn, modelFolder } = setup();
    fetchFn.mockImplementationOnce(
      async () => ({ ok: true, status: 200, body: streamOf(MODEL_BYTES.slice(0, 5)) }) as Response,
    );
    await expect(manager.download(ID)).rejects.toThrow('CHECKSUM_MISMATCH: model.int8.onnx');
    expect(modelFolder()).toBeUndefined();
  });

  it('reports a quota that runs out while writing as NO_SPACE', async () => {
    const { manager, modelFolder } = setup();
    FakeFileHandle.writeError = new DOMException('quota', 'QuotaExceededError');
    await expect(manager.download(ID)).rejects.toThrow('NO_SPACE');
    expect(modelFolder()).toBeUndefined();
  });

  it('drives the simulated engine until the WASM engine lands', async () => {
    const { manager } = setup();
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, models: manager });
    expect(await engine.isModelDownloaded()).toBe(false);
    await expect(engine.startRecording()).rejects.toThrow('not downloaded');
    await manager.download(ID);
    expect(await engine.isModelDownloaded()).toBe(true);
  });
});
