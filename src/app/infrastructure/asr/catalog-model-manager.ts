import type { AsrModelSpec } from 'capacitor-offline-asr';
import type {
  ModelProgressCallback,
  SpeechModel,
  SpeechModelManager,
  SpeechModelState,
} from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { ASR_MODEL_CATALOG, catalogEntry } from './asr-models';

export const ACTIVE_MODEL_KEY = 'asr.activeModel';

/** Shared part of both managers: the catalog and the persisted choice. */
export abstract class CatalogModelManager implements SpeechModelManager {
  readonly models: readonly SpeechModel[] = ASR_MODEL_CATALOG.map((e) => e.model);
  private activeId = ASR_MODEL_CATALOG[0].model.id;

  constructor(private readonly prefs: KeyValueStore) {}

  async restore(): Promise<void> {
    const saved = await this.prefs.get(ACTIVE_MODEL_KEY);
    // An id from an older app version that is no longer offered falls back to the default.
    if (saved && this.models.some((m) => m.id === saved)) {
      this.activeId = saved;
      return;
    }
    // Without a saved choice, keep a model that is already on the device (e.g. the previous
    // default) instead of asking for a new download after an update. Save it, so downloading
    // another model later does not change the active one on the next start.
    try {
      for (const model of this.models) {
        if ((await this.state(model.id)).installed) {
          this.activeId = model.id;
          await this.prefs.set(ACTIVE_MODEL_KEY, model.id);
          return;
        }
      }
    } catch {
      // Storage not readable: stay with the default; the first screen reports the problem.
    }
  }

  activeModelId(): string {
    return this.activeId;
  }

  /** The plugin spec of the active model, for the speech engine. */
  activeSpec(): AsrModelSpec {
    return catalogEntry(this.activeId).spec;
  }

  async setActiveModel(id: string): Promise<void> {
    catalogEntry(id); // throws for unknown ids
    this.activeId = id;
    await this.prefs.set(ACTIVE_MODEL_KEY, id);
  }

  abstract state(id: string): Promise<SpeechModelState>;
  abstract download(
    id: string,
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void>;
  abstract importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean>;
  abstract remove(id: string): Promise<void>;
}
