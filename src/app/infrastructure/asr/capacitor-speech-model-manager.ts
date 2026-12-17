import type { OfflineAsrPlugin } from 'capacitor-offline-asr';
import type { ModelProgressCallback, SpeechModelState } from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { catalogEntry } from './asr-models';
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

  async download(id: string, onProgress?: ModelProgressCallback): Promise<void> {
    await this.withProgress(id, onProgress, () =>
      this.plugin.downloadModel({ model: catalogEntry(id).spec }),
    );
  }

  async importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean> {
    const result = await this.withProgress(id, onProgress, () =>
      this.plugin.importModel({ model: catalogEntry(id).spec }),
    );
    return !result.cancelled;
  }

  async remove(id: string): Promise<void> {
    await this.plugin.deleteModel({ modelId: catalogEntry(id).model.id });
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
