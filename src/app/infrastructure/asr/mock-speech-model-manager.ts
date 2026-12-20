import {
  DownloadCancelledError,
  type ModelProgressCallback,
  type SpeechModelState,
} from '../../core/domain';
import { type KeyValueStore, memoryStore } from '../platform/key-value-store';
import { catalogEntry } from './asr-models';
import { CatalogModelManager } from './catalog-model-manager';

export interface MockSpeechModelOptions {
  /** Milliseconds per simulated progress step; use 0 in tests. */
  readonly delayMs?: number;
  /** Ids that start as installed. */
  readonly installed?: readonly string[];
  /** What the simulated folder picker does. */
  readonly importOutcome?: 'ok' | 'cancel' | 'missing-files';
  readonly prefs?: KeyValueStore;
}

/** Simulated model storage for the browser, the UI and tests. Nothing is downloaded. */
export class MockSpeechModelManager extends CatalogModelManager {
  private readonly installed: Set<string>;
  private readonly delayMs: number;
  importOutcome: 'ok' | 'cancel' | 'missing-files';

  constructor(options: MockSpeechModelOptions = {}) {
    super(options.prefs ?? memoryStore());
    this.installed = new Set(options.installed ?? []);
    this.delayMs = options.delayMs ?? 300;
    this.importOutcome = options.importOutcome ?? 'ok';
  }

  /** Synchronous check for the mock speech engine. */
  isInstalled(id: string): boolean {
    return this.installed.has(id);
  }

  async state(id: string): Promise<SpeechModelState> {
    const { model } = catalogEntry(id);
    const installed = this.installed.has(id);
    return { installed, bytesOnDevice: installed ? model.sizeBytes : 0 };
  }

  async download(
    id: string,
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void> {
    catalogEntry(id);
    await this.simulateProgress(onProgress, signal);
    this.installed.add(id);
    this.modelInstalled(id);
  }

  async importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean> {
    catalogEntry(id);
    if (this.importOutcome === 'cancel') return false;
    if (this.importOutcome === 'missing-files') {
      throw new Error(`MISSING_FILES: ${catalogEntry(id).spec.files[0].fileName}`);
    }
    await this.simulateProgress(onProgress);
    this.installed.add(id);
    this.modelInstalled(id);
    return true;
  }

  async completeOptionalFiles(id: string): Promise<void> {
    catalogEntry(id);
  }

  async hasOptionalFiles(id: string): Promise<boolean> {
    catalogEntry(id);
    return true;
  }

  async remove(id: string): Promise<void> {
    catalogEntry(id);
    this.installed.delete(id);
  }

  protected async removeRetired(): Promise<void> {
    // Nothing stored.
  }

  private async simulateProgress(
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void> {
    for (let percent = 0; percent <= 100; percent += 10) {
      if (signal?.aborted) throw new DownloadCancelledError();
      onProgress?.(percent);
      if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs / 4));
    }
  }
}
