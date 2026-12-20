import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { isDownloadCancelled, type SpeechModel, type SpeechModelState } from '../../core/domain';
import { SPEECH_MODEL_MANAGER } from '../../core/di/tokens';
import { learnedHotwords } from '../../infrastructure/asr/hotwords';
import { LearnedCorrections } from '../learning/learned-corrections';

export interface ModelRow {
  readonly model: SpeechModel;
  readonly state: SpeechModelState | null;
  readonly active: boolean;
}

export interface ModelJob {
  readonly id: string;
  readonly kind: 'download' | 'import';
  readonly percent: number;
  /** A cancel was asked for and has not ended the job yet. */
  readonly cancelling?: boolean;
}

/**
 * Use cases of the model settings: choose, download, import (offline) and delete models.
 * Provided by the page, not the panel, so a running job outlives closing the panel.
 */
@Injectable()
export class ModelSettingsStore {
  private readonly manager = inject(SPEECH_MODEL_MANAGER);
  private readonly learned = inject(LearnedCorrections);

  readonly activeId = signal(this.manager.activeModelId());
  readonly states = signal<ReadonlyMap<string, SpeechModelState>>(new Map());
  /** The running download or import; only one at a time. */
  readonly job = signal<ModelJob | null>(null);
  private abort: AbortController | null = null;
  /** Id whose deletion waits for confirmation. */
  readonly confirmDelete = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  /**
   * Counts finished changes (choice, download, import, delete). The page re-checks the active
   * model on every change, also when the panel was closed while a job was still running.
   */
  readonly revision = signal(0);

  /** The saved hotword list, one term per line, as normalized by the manager. */
  readonly hotwords = signal(this.manager.hotwords().join('\n'));
  /** Number of saved terms after the last save in this panel; null before any save. */
  readonly hotwordsSaved = signal<number | null>(null);
  /** The active model can use the hotword list. */
  readonly hotwordsSupported = computed(
    () => this.manager.models.find((m) => m.id === this.activeId())?.hotwords === true,
  );
  /** Words from learned corrections are favoured too. */
  readonly useLearned = signal(this.manager.useLearnedHotwords());
  /** The words the learned corrections give, most used first. */
  private readonly learnedWords = computed(() =>
    learnedHotwords(
      this.learned.items().map((i) => ({
        key: i.key,
        value: i.value,
        hits: i.hits,
        updatedAt: i.updatedAt,
        everywhere: !i.context.prev && !i.context.next,
        // AVA stores every learning step with an id; Negar's entries have none.
        learnedHere: i.entries.some((e) => !!e.step),
      })),
    ),
  );
  readonly learnedCount = computed(() => this.learnedWords().length);
  /** Learned words are favoured now: an empty own list does not mean normal speed. */
  readonly learnedActive = computed(() => this.useLearned() && this.learnedCount() > 0);

  constructor() {
    // The engine reads the words when it loads the model: keep them in step with the corrections.
    effect(() => this.manager.setLearnedHotwords(this.learnedWords()));
  }

  /** Some model in the catalog can use hotwords: the list is worth showing. */
  readonly hotwordsOffered = this.manager.models.some((m) => m.hotwords === true);

  readonly rows = computed<ModelRow[]>(() =>
    this.manager.models.map((model) => ({
      model,
      state: this.states().get(model.id) ?? null,
      active: model.id === this.activeId(),
    })),
  );

  async refresh(): Promise<void> {
    try {
      const entries = await Promise.all(
        this.manager.models.map(async (m) => [m.id, await this.manager.state(m.id)] as const),
      );
      this.states.set(new Map(entries));
    } catch (e) {
      this.fail(e);
    }
  }

  async select(id: string): Promise<void> {
    this.error.set(null);
    try {
      await this.manager.setActiveModel(id);
      // The manager's choice, not `id`: a later selection may have finished before this one.
      this.activeId.set(this.manager.activeModelId());
      this.revision.update((r) => r + 1);
    } catch (e) {
      this.fail(e);
    }
  }

  download(id: string): Promise<void> {
    return this.runJob(id, 'download', (p, signal) =>
      this.manager.download(id, p, signal).then(() => true),
    );
  }

  /** Stops the running download; its model is then simply not on the device. */
  cancel(): void {
    const job = this.job();
    if (!job || job.kind !== 'download' || job.cancelling || !this.abort) return;
    this.job.set({ ...job, cancelling: true });
    this.abort.abort();
  }

  importFromFolder(id: string): Promise<void> {
    return this.runJob(id, 'import', (p) => this.manager.importFromFolder(id, p));
  }

  async remove(id: string): Promise<void> {
    if (this.confirmDelete() !== id) {
      this.confirmDelete.set(id); // first tap asks, second tap deletes
      return;
    }
    this.confirmDelete.set(null);
    this.error.set(null);
    try {
      await this.manager.remove(id);
    } catch (e) {
      this.fail(e);
    }
    await this.refresh();
    this.revision.update((r) => r + 1);
  }

  /**
   * Resolves once the learned corrections are read and handed to the manager, so the first model
   * load (the warm-up at start) already has their words and needs no rebuild later.
   */
  async ready(): Promise<void> {
    await this.learned.ready;
    this.manager.setLearnedHotwords(this.learnedWords());
  }

  /** Favours learned words too, or stops; the engine rebuilds its recognizer on the next use. */
  async setUseLearned(on: boolean): Promise<void> {
    this.error.set(null);
    try {
      await this.manager.setUseLearnedHotwords(on);
      this.useLearned.set(on);
      this.revision.update((r) => r + 1);
    } catch (e) {
      this.fail(e);
    }
  }

  /** Normalizes and saves the terms; the engine rebuilds its recognizer on the next use. */
  async saveHotwords(text: string): Promise<void> {
    this.error.set(null);
    try {
      const kept = await this.manager.setHotwords(text);
      this.hotwords.set(kept.join('\n'));
      this.hotwordsSaved.set(kept.length);
      this.revision.update((r) => r + 1);
    } catch (e) {
      this.fail(e);
    }
  }

  private async runJob(
    id: string,
    kind: ModelJob['kind'],
    run: (onProgress: (percent: number) => void, signal: AbortSignal) => Promise<boolean>,
  ): Promise<void> {
    if (this.job()) return;
    this.error.set(null);
    this.confirmDelete.set(null);
    this.job.set({ id, kind, percent: 0 });
    const abort = (this.abort = new AbortController());
    try {
      await run(
        (percent) => this.job.update((j) => j && { ...j, percent: Math.round(percent) }),
        abort.signal,
      );
    } catch (e) {
      if (!isDownloadCancelled(e)) this.fail(e);
    } finally {
      this.abort = null;
      this.job.set(null);
    }
    await this.refresh();
    this.revision.update((r) => r + 1);
  }

  private fail(e: unknown): void {
    const message = e instanceof Error ? e.message : String(e);
    // The raw message or error code; the panel shows it in the interface language.
    this.error.set(message);
  }
}
