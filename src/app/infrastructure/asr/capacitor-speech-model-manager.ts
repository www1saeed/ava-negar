import type { OfflineAsrPlugin } from 'capacitor-offline-asr';
import {
  DownloadCancelledError,
  isDownloadCancelled,
  type ModelProgressCallback,
  type SpeechModelState,
} from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { catalogEntry } from './asr-models';
import { toSpeechError } from './speech-errors';
import { CatalogModelManager } from './catalog-model-manager';

/** Models on the device, managed by the `capacitor-offline-asr` plugin. */
export class CapacitorSpeechModelManager extends CatalogModelManager {
  constructor(
    private readonly plugin: OfflineAsrPlugin,
    prefs: KeyValueStore,
  ) {
    super(prefs);
  }

  async state(id: string): Promise<SpeechModelState> {
    const info = await this.plugin.getModelInfo({ model: catalogEntry(id).spec });
    return { installed: info.available, bytesOnDevice: info.sizeBytes };
  }

  async download(
    id: string,
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void> {
    const { spec } = catalogEntry(id);
    await this.withProgress(id, onProgress, () =>
      cancellableDownload(this.plugin, spec.id, signal, () =>
        this.plugin.downloadModel({ model: spec }),
      ),
    );
    this.modelInstalled(id);
  }

  async completeOptionalFiles(id: string): Promise<void> {
    const { spec } = catalogEntry(id);
    const info = await this.plugin.getModelInfo({ model: spec });
    // The plugin downloads only the files that are missing or have the wrong size; its HTTP
    // timeouts end a stall.
    if (info.available && info.optionalComplete !== true) {
      await this.plugin.downloadModel({ model: spec });
    }
  }

  async hasOptionalFiles(id: string): Promise<boolean> {
    const { spec } = catalogEntry(id);
    const info = await this.plugin.getModelInfo({ model: spec });
    return info.available && info.optionalComplete === true;
  }

  async importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean> {
    const result = await this.withProgress(id, onProgress, () =>
      this.plugin.importModel({ model: catalogEntry(id).spec }),
    );
    if (!result.cancelled) this.modelInstalled(id);
    return !result.cancelled;
  }

  async remove(id: string): Promise<void> {
    await this.plugin.deleteModel({ modelId: catalogEntry(id).model.id });
  }

  protected async removeRetired(id: string, when = () => true): Promise<void> {
    if (when()) await this.plugin.deleteModel({ modelId: id }); // a missing folder is no error
  }

  private async withProgress<T>(
    id: string,
    onProgress: ModelProgressCallback | undefined,
    run: () => Promise<T>,
  ): Promise<T> {
    const handle = onProgress
      ? await this.plugin.addListener('downloadProgress', (e) => {
          if (e.modelId === id) onProgress(e.percent);
        })
      : undefined;
    try {
      return await run();
    } finally {
      await handle?.remove();
    }
  }
}

/**
 * Runs a plugin download that `signal` can stop: aborting asks the plugin to cancel it, and the
 * plugin's rejection (code `CANCELLED`) becomes a {@link DownloadCancelledError}.
 */
export async function cancellableDownload<T>(
  plugin: Pick<OfflineAsrPlugin, 'cancelDownload'>,
  modelId: string,
  signal: AbortSignal | undefined,
  run: () => Promise<T>,
): Promise<T> {
  if (signal?.aborted) throw new DownloadCancelledError();
  const cancel = () => void plugin.cancelDownload({ modelId }).catch(() => undefined);
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    return await run();
  } catch (e) {
    if (isDownloadCancelled(e) || signal?.aborted) throw new DownloadCancelledError();
    // The message names a reason with its own text (I18n.errorText).
    if (e instanceof Error && /^(?:NO_SPACE|CHECKSUM_MISMATCH):/.test(e.message)) throw e;
    throw toSpeechError(e, 'DOWNLOAD_FAILED');
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
