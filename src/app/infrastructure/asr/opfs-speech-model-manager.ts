import type { AsrModelFile } from 'capacitor-offline-asr';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import {
  DownloadCancelledError,
  isDownloadCancelled,
  SpeechError,
  type ModelProgressCallback,
  type SpeechModelState,
} from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { type CatalogEntry, catalogEntry } from './asr-models';
import { CatalogModelManager } from './catalog-model-manager';
import { isOptionalFile } from './hotwords';

/** Folder in the origin private file system (OPFS) that holds one sub-folder per model. */
export const MODELS_DIR = 'models';
/** Written last, after every file is complete and verified: only then a model counts as installed. */
export const COMPLETE_MARKER = '.complete';

export interface OpfsSpeechModelOptions {
  readonly prefs: KeyValueStore;
  /** OPFS root; replaced in tests. */
  readonly root?: () => Promise<FileSystemDirectoryHandle>;
  readonly fetch?: typeof fetch;
  /** Lets the user choose the model files; `null` when cancelled. */
  readonly pickFiles?: () => Promise<readonly File[] | null>;
  /** Free bytes the browser still grants this origin, or `null` when unknown. */
  readonly freeBytes?: () => Promise<number | null>;
  /** Asks the browser not to evict the stored models under storage pressure. */
  readonly persist?: () => Promise<unknown>;
  /** Catalog lookup; replaced in tests with small files. */
  readonly entry?: (id: string) => CatalogEntry;
  /**
   * Runs `task` while holding the named lock in every tab of this origin (Web Locks API). Aborting
   * `signal` while the lock is still awaited rejects with an `AbortError`, as Web Locks does.
   */
  readonly lock?: <T>(name: string, task: () => Promise<T>, signal?: AbortSignal) => Promise<T>;
  /** How long fetching an optional file may take before it is given up. Default 30 s. */
  readonly optionalFileTimeoutMs?: number;
}

/**
 * Speech models in the browser, stored in the origin private file system (OPFS).
 *
 * Downloading is a one-time network step from Hugging Face; importing from a folder works
 * offline. Every file is checked against its SHA-256 while it streams in, so even the 262 MB
 * Whisper decoder never has to be held in memory as a whole. A failed or cancelled attempt
 * leaves nothing behind, and tabs that share the storage install and delete one model at a time.
 */
export class OpfsSpeechModelManager extends CatalogModelManager {
  private readonly root: () => Promise<FileSystemDirectoryHandle>;
  private readonly fetchFn: typeof fetch;
  private readonly pickFiles: () => Promise<readonly File[] | null>;
  private readonly freeBytes: () => Promise<number | null>;
  private readonly persist: () => Promise<unknown>;
  private readonly entry: (id: string) => CatalogEntry;
  private readonly optionalFileTimeoutMs: number;
  private readonly lock: <T>(
    name: string,
    task: () => Promise<T>,
    signal?: AbortSignal,
  ) => Promise<T>;

  constructor(options: OpfsSpeechModelOptions) {
    super(options.prefs);
    this.root = options.root ?? (() => navigator.storage.getDirectory());
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.pickFiles = options.pickFiles ?? pickModelFiles;
    this.freeBytes = options.freeBytes ?? browserFreeBytes;
    this.persist = options.persist ?? (() => navigator.storage.persist?.() ?? Promise.resolve());
    this.entry = options.entry ?? catalogEntry;
    this.lock = options.lock ?? webLock;
    this.optionalFileTimeoutMs = options.optionalFileTimeoutMs ?? 30_000;
  }

  /** True when this browser offers OPFS. */
  static isSupported(): boolean {
    return (
      typeof navigator !== 'undefined' && typeof navigator.storage?.getDirectory === 'function'
    );
  }

  async state(id: string): Promise<SpeechModelState> {
    const { spec } = this.entry(id);
    const dir = await this.modelDir(id);
    if (!dir) return { installed: false, bytesOnDevice: 0 };
    let bytesOnDevice = 0;
    let complete = (await fileSize(dir, COMPLETE_MARKER)) !== null;
    for (const file of spec.files) {
      const size = await fileSize(dir, file.fileName);
      bytesOnDevice += size ?? 0;
      // A missing or damaged optional file only turns hotwords off; it is repaired on demand.
      if (isOptionalFile(file)) continue;
      if (size === null || (file.sizeBytes !== undefined && size !== file.sizeBytes)) {
        complete = false;
      }
    }
    return { installed: complete, bytesOnDevice };
  }

  async hasOptionalFiles(id: string): Promise<boolean> {
    const { spec } = this.entry(id);
    const dir = await this.modelDir(id);
    if (!dir) return false;
    for (const file of spec.files.filter(isOptionalFile)) {
      const size = await fileSize(dir, file.fileName);
      if (size === null || (file.sizeBytes !== undefined && size !== file.sizeBytes)) return false;
    }
    return true;
  }

  async completeOptionalFiles(id: string): Promise<void> {
    const { spec } = this.entry(id);
    const optional = spec.files.filter(isOptionalFile);
    if (!optional.length) return;
    await this.withModelLock(id, async () => {
      if (!(await this.state(id)).installed) return;
      const dir = (await this.modelDir(id))!;
      for (const file of optional) {
        if ((await fileSize(dir, file.fileName)) === file.sizeBytes) continue;
        // Small files: read whole and check before writing. A stalled request ends at the
        // deadline, so it never holds the model's lock for long.
        const response = await this.fetchFn(file.url, {
          signal: AbortSignal.timeout(this.optionalFileTimeoutMs),
        });
        if (!response.ok) {
          throw new Error(`DOWNLOAD_FAILED: ${file.fileName} (HTTP ${response.status})`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        const wrongSize = file.sizeBytes !== undefined && bytes.byteLength !== file.sizeBytes;
        if (wrongSize || (file.sha256 && bytesToHex(sha256(bytes)) !== file.sha256)) {
          throw new Error(`CHECKSUM_MISMATCH: ${file.fileName}`);
        }
        try {
          const writable = await (
            await dir.getFileHandle(file.fileName, { create: true })
          ).createWritable();
          try {
            await writable.write(bytes);
            await writable.close();
          } catch (e) {
            await writable.abort().catch(() => undefined);
            throw e;
          }
        } catch (e) {
          // No empty or partial file stays behind; the next attempt starts over.
          await dir.removeEntry(file.fileName).catch(() => undefined);
          throw e;
        }
      }
    });
  }

  async download(
    id: string,
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) throw new DownloadCancelledError();
    await this.withModelLock(
      id,
      async () => {
        // Cancelled while another tab held the lock: stop here, whatever that tab did.
        if (signal?.aborted) throw new DownloadCancelledError();
        // Another tab may have installed it while this one waited for the lock.
        if ((await this.state(id)).installed) {
          onProgress?.(100);
          return;
        }
        await this.install(id, onProgress, signal, async (file) => {
          const response = await this.fetchFn(file.url, { signal });
          if (!response.ok || !response.body) {
            throw new Error(`DOWNLOAD_FAILED: ${file.fileName} (HTTP ${response.status})`);
          }
          return response.body;
        }).catch((e: unknown) => {
          // How fetch and its stream report a lost connection.
          throw e instanceof TypeError
            ? new SpeechError('DOWNLOAD_FAILED', e.message, { cause: e })
            : e;
        });
      },
      signal,
    );
    this.modelInstalled(id);
  }

  async importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean> {
    const { spec } = this.entry(id);
    const picked = await this.pickFiles();
    if (!picked) return false;
    // Folder uploads also carry sub-folders: match by file name, the first hit wins.
    const byName = new Map<string, File>();
    for (const file of picked) if (!byName.has(file.name)) byName.set(file.name, file);
    const missing = spec.files
      .filter((f) => !byName.has(f.fileName) && !isOptionalFile(f))
      .map((f) => f.fileName);
    if (missing.length > 0) throw new Error(`MISSING_FILES: ${missing.join(', ')}`);
    // A file of the wrong size is the wrong file: refuse it before anything is written. A wrong
    // optional file (another vocabulary) is left out instead; hotwords fetch the right one.
    const fits = (f: AsrModelFile) => {
      const picked = byName.get(f.fileName);
      return !picked || f.sizeBytes === undefined || picked.size === f.sizeBytes;
    };
    const wrongSize = spec.files.find((f) => !fits(f) && !isOptionalFile(f));
    if (wrongSize) throw new Error(`CHECKSUM_MISMATCH: ${wrongSize.fileName}`);
    await this.withModelLock(id, () =>
      this.install(id, onProgress, undefined, async (file) =>
        fits(file) ? byName.get(file.fileName)?.stream() : undefined,
      ),
    );
    this.modelInstalled(id);
    return true;
  }

  async remove(id: string): Promise<void> {
    this.entry(id); // throws for unknown ids
    await this.withModelLock(id, async () => removeIfPresent(await this.modelsDir(), id));
  }

  protected async removeRetired(id: string, when = () => true): Promise<void> {
    await this.withModelLock(id, async () => {
      const models = await this.modelsDir();
      if (when()) await removeIfPresent(models, id);
    });
  }

  /** Serialises installing and deleting one model across all tabs that share this OPFS. */
  /** With `signal`, a cancel also ends the wait for another tab's lock. */
  private async withModelLock<T>(
    id: string,
    task: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    try {
      return await this.lock(`ava-negar:model:${id}`, task, signal);
    } catch (e) {
      throw signal?.aborted && isDownloadCancelled(e) ? new DownloadCancelledError() : e;
    }
  }

  private async install(
    id: string,
    onProgress: ModelProgressCallback | undefined,
    signal: AbortSignal | undefined,
    /** The file's content; `undefined` for an optional file that is not at hand (import). */
    open: (file: AsrModelFile) => Promise<ReadableStream<Uint8Array> | undefined>,
  ): Promise<void> {
    const { spec, model } = this.entry(id);
    const free = await this.freeBytes();
    if (free !== null && free < model.sizeBytes) {
      throw new Error(`NO_SPACE: ${Math.ceil(model.sizeBytes / 1e6)} MB`);
    }
    // Firefox asks the user: a question nobody answers must not hold the download.
    void this.persist().catch((e: unknown) => console.warn(e));

    const models = await this.modelsDir();
    // Start clean: no stale marker or partial files from an earlier attempt.
    await removeIfPresent(models, id);
    const dir = await models.getDirectoryHandle(id, { create: true });
    const total = model.sizeBytes || 1;
    let written = 0;
    onProgress?.(0);
    try {
      for (const file of spec.files) {
        try {
          const stream = await open(file);
          if (!stream) continue;
          const hash = sha256.create();
          const target = await dir.getFileHandle(file.fileName, { create: true });
          if (typeof target.createWritable !== 'function') throw new Error('OPFS_UNSUPPORTED');
          const writable = await target.createWritable();
          let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
          let fileBytes = 0;
          // A read that waits for the network ends at once on abort (it then reports `done`).
          const stop = () => void reader?.cancel().catch(() => undefined);
          signal?.addEventListener('abort', stop, { once: true });
          try {
            reader = stream.getReader();
            if (signal?.aborted) throw new DownloadCancelledError();
            for (;;) {
              const { done, value } = await reader.read();
              // A stream that ignores the signal (or a chunk that was already on its way) stops here.
              if (signal?.aborted) throw new DownloadCancelledError();
              if (done) break;
              fileBytes += value.byteLength;
              // Never write more than the catalog promises: a larger file is the wrong file.
              if (file.sizeBytes !== undefined && fileBytes > file.sizeBytes) {
                throw new Error(`CHECKSUM_MISMATCH: ${file.fileName}`);
              }
              hash.update(value);
              await writable.write(value as Uint8Array<ArrayBuffer>);
              written += value.byteLength;
              onProgress?.(Math.min(100, (written / total) * 100));
            }
            if (file.sizeBytes !== undefined && fileBytes !== file.sizeBytes) {
              throw new Error(`CHECKSUM_MISMATCH: ${file.fileName}`);
            }
            await writable.close();
          } catch (e) {
            await reader?.cancel().catch(() => undefined);
            await writable.abort().catch(() => undefined);
            throw e;
          } finally {
            signal?.removeEventListener('abort', stop);
          }
          if (file.sha256 && bytesToHex(hash.digest()) !== file.sha256) {
            throw new Error(`CHECKSUM_MISMATCH: ${file.fileName}`);
          }
        } catch (e) {
          // The model works without an optional file (the hotwords vocabulary): a failed
          // download or a wrong copy leaves it out, and hotwords fetch it again later.
          if (!isOptionalFile(file) || signal?.aborted || isDownloadCancelled(e)) throw e;
          if (isQuotaExceeded(e)) throw e;
          await dir.removeEntry(file.fileName).catch(() => undefined);
        }
      }
      // The last check: a cancel during the final write or hash must not end in an installed model.
      if (signal?.aborted) throw new DownloadCancelledError();
      await writeText(dir, COMPLETE_MARKER, new Date().toISOString());
    } catch (e) {
      await removeIfPresent(models, id).catch(() => undefined);
      if (isDownloadCancelled(e)) throw new DownloadCancelledError();
      // The quota can shrink during the download, e.g. while another tab loads a model.
      if (isQuotaExceeded(e)) {
        throw new Error(`NO_SPACE: ${Math.ceil(model.sizeBytes / 1e6)} MB`, { cause: e });
      }
      throw e;
    }
    onProgress?.(100);
  }

  private async modelsDir(): Promise<FileSystemDirectoryHandle> {
    return (await this.root()).getDirectoryHandle(MODELS_DIR, { create: true });
  }

  private async modelDir(id: string): Promise<FileSystemDirectoryHandle | null> {
    try {
      return await (await this.modelsDir()).getDirectoryHandle(id);
    } catch (e) {
      if (isNotFound(e)) return null;
      throw e;
    }
  }
}

/** Opens the browser's folder picker (file picker where folders are not supported). */
export function pickModelFiles(): Promise<readonly File[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if ('webkitdirectory' in input) input.webkitdirectory = true;
    input.addEventListener('change', () => resolve(input.files ? [...input.files] : null), {
      once: true,
    });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

async function browserFreeBytes(): Promise<number | null> {
  const estimate = await navigator.storage.estimate?.();
  if (estimate?.quota === undefined) return null;
  return estimate.quota - (estimate.usage ?? 0);
}

async function fileSize(dir: FileSystemDirectoryHandle, name: string): Promise<number | null> {
  try {
    return (await (await dir.getFileHandle(name)).getFile()).size;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

async function writeText(dir: FileSystemDirectoryHandle, name: string, text: string) {
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await writable.write(text);
  await writable.close();
}

async function removeIfPresent(dir: FileSystemDirectoryHandle, name: string): Promise<void> {
  try {
    await dir.removeEntry(name, { recursive: true });
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
}

/** Web Locks where available; without them (very old browsers) the task simply runs. */
function webLock<T>(name: string, task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? (locks.request(name, { signal }, task) as Promise<T>) : task();
}

function isQuotaExceeded(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'QuotaExceededError';
}

function isNotFound(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'NotFoundError';
}
