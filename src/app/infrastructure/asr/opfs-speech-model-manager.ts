import type { AsrModelFile } from 'capacitor-offline-asr';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { ModelProgressCallback, SpeechModelState } from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { type CatalogEntry, catalogEntry } from './asr-models';
import { CatalogModelManager } from './catalog-model-manager';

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
}

/**
 * Speech models in the browser, stored in the origin private file system (OPFS).
 *
 * Downloading is a one-time network step from Hugging Face; importing from a folder works
 * offline. Every file is checked against its SHA-256 while it streams in, so even the 262 MB
 * Whisper decoder never has to be held in memory as a whole. A failed or cancelled attempt
 * leaves nothing behind.
 */
export class OpfsSpeechModelManager extends CatalogModelManager {
  private readonly root: () => Promise<FileSystemDirectoryHandle>;
  private readonly fetchFn: typeof fetch;
  private readonly pickFiles: () => Promise<readonly File[] | null>;
  private readonly freeBytes: () => Promise<number | null>;
  private readonly persist: () => Promise<unknown>;
  private readonly entry: (id: string) => CatalogEntry;

  constructor(options: OpfsSpeechModelOptions) {
    super(options.prefs);
    this.root = options.root ?? (() => navigator.storage.getDirectory());
    this.fetchFn = options.fetch ?? ((input, init) => fetch(input, init));
    this.pickFiles = options.pickFiles ?? pickModelFiles;
    this.freeBytes = options.freeBytes ?? browserFreeBytes;
    this.persist = options.persist ?? (() => navigator.storage.persist?.() ?? Promise.resolve());
    this.entry = options.entry ?? catalogEntry;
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
      if (size === null || (file.sizeBytes !== undefined && size !== file.sizeBytes)) {
        complete = false;
      }
    }
    return { installed: complete, bytesOnDevice };
  }

  async download(id: string, onProgress?: ModelProgressCallback): Promise<void> {
    await this.install(id, onProgress, async (file) => {
      const response = await this.fetchFn(file.url);
      if (!response.ok || !response.body) {
        throw new Error(`DOWNLOAD_FAILED: ${file.fileName} (HTTP ${response.status})`);
      }
      return response.body;
    });
  }

  async importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean> {
    const { spec } = this.entry(id);
    const picked = await this.pickFiles();
    if (!picked) return false;
    // Folder uploads also carry sub-folders: match by file name, the first hit wins.
    const byName = new Map<string, File>();
    for (const file of picked) if (!byName.has(file.name)) byName.set(file.name, file);
    const missing = spec.files.filter((f) => !byName.has(f.fileName)).map((f) => f.fileName);
    if (missing.length > 0) throw new Error(`MISSING_FILES: ${missing.join(', ')}`);
    await this.install(id, onProgress, async (file) => byName.get(file.fileName)!.stream());
    return true;
  }

  async remove(id: string): Promise<void> {
    this.entry(id); // throws for unknown ids
    await removeIfPresent(await this.modelsDir(), id);
  }

  private async install(
    id: string,
    onProgress: ModelProgressCallback | undefined,
    open: (file: AsrModelFile) => Promise<ReadableStream<Uint8Array>>,
  ): Promise<void> {
    const { spec, model } = this.entry(id);
    const free = await this.freeBytes();
    if (free !== null && free < model.sizeBytes) {
      throw new Error(`NO_SPACE: ${Math.ceil(model.sizeBytes / 1e6)} MB`);
    }
    await this.persist();

    const models = await this.modelsDir();
    // Start clean: no stale marker or partial files from an earlier attempt.
    await removeIfPresent(models, id);
    const dir = await models.getDirectoryHandle(id, { create: true });
    const total = model.sizeBytes || 1;
    let written = 0;
    onProgress?.(0);
    try {
      for (const file of spec.files) {
        const hash = sha256.create();
        const target = await dir.getFileHandle(file.fileName, { create: true });
        if (typeof target.createWritable !== 'function') throw new Error('OPFS_UNSUPPORTED');
        const writable = await target.createWritable();
        try {
          const reader = (await open(file)).getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            hash.update(value);
            await writable.write(value as Uint8Array<ArrayBuffer>);
            written += value.byteLength;
            onProgress?.(Math.min(100, (written / total) * 100));
          }
          await writable.close();
        } catch (e) {
          await writable.abort().catch(() => undefined);
          throw e;
        }
        if (file.sha256 && bytesToHex(hash.digest()) !== file.sha256) {
          throw new Error(`CHECKSUM_MISMATCH: ${file.fileName}`);
        }
      }
      await writeText(dir, COMPLETE_MARKER, new Date().toISOString());
    } catch (e) {
      await removeIfPresent(models, id).catch(() => undefined);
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

function isNotFound(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'NotFoundError';
}
