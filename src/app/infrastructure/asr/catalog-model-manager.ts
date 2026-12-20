import type { AsrModelSpec } from 'capacitor-offline-asr';
import type {
  ModelProgressCallback,
  SpeechModel,
  SpeechModelManager,
  SpeechModelState,
} from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';
import { ASR_MODEL_CATALOG, catalogEntry, RETIRED_ASR_MODELS } from './asr-models';
import { combineHotwords, HOTWORDS_SCORE, normalizeHotwords, supportsHotwords } from './hotwords';

export const ACTIVE_MODEL_KEY = 'asr.activeModel';
export const HOTWORDS_KEY = 'asr.hotwords';
export const LEARNED_HOTWORDS_KEY = 'asr.hotwords.learned';

/** Shared part of both managers: the catalog and the persisted choice. */
export abstract class CatalogModelManager implements SpeechModelManager {
  readonly models: readonly SpeechModel[] = ASR_MODEL_CATALOG.map((e) => e.model);
  private activeId = ASR_MODEL_CATALOG[0].model.id;
  /** A retired model that recognizes while its successor, the active model, is not installed. */
  private standIn: string | null = null;
  /** The start's deletion of retired models, still running or done. */
  private cleanup: Promise<void> = Promise.resolve();
  private terms: readonly string[] = [];
  private learnedTerms: readonly string[] = [];
  private useLearned = false;

  constructor(private readonly prefs: KeyValueStore) {}

  async restore({ retainUntilSuccessorInstalled = false } = {}): Promise<void> {
    await this.restoreHotwords();
    await this.restoreActiveModel();
    await this.findStandIn();
    // In the background: freeing the space must not delay the start, and a failure only leaves it.
    this.cleanup = this.removeReplacedModels(retainUntilSuccessorInstalled);
  }

  private async restoreActiveModel(): Promise<void> {
    const stored = await this.prefs.get(ACTIVE_MODEL_KEY);
    // A retired model's choice goes to its successor; any other id from an older app version
    // that is no longer offered falls back to the default.
    const saved = currentModelId(stored);
    if (saved && this.models.some((m) => m.id === saved)) {
      this.activeId = saved;
      if (saved !== stored) await this.prefs.set(ACTIVE_MODEL_KEY, saved);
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

  /** Recognize with an installed retired model while the active model, its successor, is not. */
  private async findStandIn(): Promise<void> {
    this.standIn = null;
    const active = this.activeId;
    try {
      if ((await this.state(active)).installed) return;
      for (const retired of RETIRED_ASR_MODELS) {
        if (retired.successor !== active) continue;
        // A later choice may have been made meanwhile: then this lookup is out of date.
        if ((await this.state(retired.model.id)).installed && this.activeId === active) {
          this.standIn = retired.model.id;
          return;
        }
      }
    } catch {
      // Storage not readable: the first screen reports the problem.
    }
  }

  /**
   * Deletes a retired model once the device has another way to recognize: its successor or the
   * chosen model is installed. Until then it stays, even when it is not standing in, so a switch
   * back to its successor still works offline. The settings do not list it, so nobody else can.
   */
  private async removeReplacedModels(retainUntilSuccessorInstalled: boolean): Promise<void> {
    for (const retired of RETIRED_ASR_MODELS) {
      if (retired.model.id === this.standIn) continue;
      try {
        // Only when something is there: on Android a delete also unloads the engine.
        if ((await this.state(retired.model.id)).bytesOnDevice === 0) continue;
        const successorInstalled = (await this.state(retired.successor)).installed;
        if (retainUntilSuccessorInstalled && !successorInstalled) continue;
        const chosen = this.activeId;
        const chosenInstalled = (await this.state(chosen)).installed;
        // Decided again at the last moment: the user may have changed the choice meanwhile, e.g.
        // back to the successor, which then needs this model as its stand-in.
        const stillReplaced = () =>
          successorInstalled || (chosenInstalled && this.activeId === chosen);
        if (stillReplaced()) await this.removeRetired(retired.model.id, stillReplaced);
      } catch {
        // Storage not readable: try again on the next start.
      }
    }
  }

  /**
   * Call when a model is installed: once the active model is there, it takes over from its stand-in,
   * whose files go.
   */
  protected modelInstalled(id: string): void {
    const standIn = this.standIn;
    if (!standIn || id !== this.activeId) return;
    this.standIn = null;
    void this.removeRetired(standIn).catch(() => undefined);
  }

  /**
   * Drops a stand-in whose files are gone and looks again. Another page over the same storage (the
   * add-on's options page next to its recorder) deletes it once it has installed the successor,
   * and this manager does not hear of it. Call when loading the engine's model failed.
   */
  async recheckStandIn(): Promise<void> {
    const standIn = this.standIn;
    if (!standIn) return;
    try {
      if ((await this.state(standIn)).installed) return;
    } catch {
      return; // Storage not readable: nothing better to choose.
    }
    if (this.standIn === standIn) await this.findStandIn();
  }

  activeModelId(): string {
    return this.activeId;
  }

  /**
   * The model the engine recognizes with: the active one, or a retired model standing in for it
   * until it is installed.
   */
  engineModelId(): string {
    return this.standIn ?? this.activeId;
  }

  /** The plugin spec the speech engine uses (engineModelId), with the hotwords it can use. */
  activeSpec(): AsrModelSpec {
    const { spec } = catalogEntry(this.engineModelId());
    const terms = this.useLearned ? combineHotwords(this.terms, this.learnedTerms) : this.terms;
    if (!terms.length || !supportsHotwords(spec)) return spec;
    return { ...spec, hotwords: [...terms], hotwordsScore: HOTWORDS_SCORE };
  }

  useLearnedHotwords(): boolean {
    return this.useLearned;
  }

  async setUseLearnedHotwords(on: boolean): Promise<void> {
    await this.prefs.set(LEARNED_HOTWORDS_KEY, String(on));
    this.useLearned = on;
  }

  setLearnedHotwords(values: readonly string[]): void {
    this.learnedTerms = normalizeHotwords(values.join('\n'));
  }

  hotwords(): readonly string[] {
    return this.terms;
  }

  async setHotwords(text: string): Promise<readonly string[]> {
    const terms = normalizeHotwords(text);
    await this.prefs.set(HOTWORDS_KEY, terms.join('\n'));
    this.terms = terms;
    return terms;
  }

  private async restoreHotwords(): Promise<void> {
    try {
      this.terms = normalizeHotwords((await this.prefs.get(HOTWORDS_KEY)) ?? '');
      this.useLearned = (await this.prefs.get(LEARNED_HOTWORDS_KEY)) === 'true';
    } catch {
      // Storage not readable: no hotwords until the user enters them again.
    }
  }

  /**
   * Fetches optional files (the hotwords vocabulary) that an installed model lacks. Does nothing
   * for a model that is not installed; rejects when the download fails.
   */
  abstract completeOptionalFiles(id: string): Promise<void>;

  /** Every optional file of the model is on the device and complete (a fast, local check). */
  abstract hasOptionalFiles(id: string): Promise<boolean>;

  /**
   * Follows a choice saved elsewhere, without restore() (the add-on's recorder page gets it with
   * each start): a retired model's id goes to its successor, a missing or unknown one keeps the
   * current model. Either way it looks for a stand-in, as setActiveModel does.
   */
  async useSavedChoice(saved: string | null): Promise<void> {
    const id = currentModelId(saved);
    await this.setActiveModel(id && this.models.some((m) => m.id === id) ? id : this.activeId);
  }

  async setActiveModel(id: string): Promise<void> {
    if (!this.models.some((m) => m.id === id)) throw new Error(`Unknown speech model: ${id}`);
    this.activeId = id;
    await this.prefs.set(ACTIVE_MODEL_KEY, id);
    // Choosing the successor again brings its stand-in back while it is still on the device. Wait
    // for the start's deletion first: it may be removing that model right now.
    if (RETIRED_ASR_MODELS.some((r) => r.successor === id)) await this.cleanup;
    await this.findStandIn();
  }

  abstract state(id: string): Promise<SpeechModelState>;
  abstract download(
    id: string,
    onProgress?: ModelProgressCallback,
    signal?: AbortSignal,
  ): Promise<void>;
  abstract importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean>;
  abstract remove(id: string): Promise<void>;
  /**
   * Deletes the files of a model the catalog no longer offers (RETIRED_ASR_MODELS), if present.
   * With `when`, only if it still holds right before the delete, after any wait for a lock.
   */
  protected abstract removeRetired(id: string, when?: () => boolean): Promise<void>;
}

/** A saved model id as the catalog knows it now: a retired model's id becomes its successor's. */
function currentModelId(saved: string | null): string | null {
  return RETIRED_ASR_MODELS.find((e) => e.model.id === saved)?.successor ?? saved;
}
