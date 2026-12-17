import { computed, inject, Injectable, signal } from '@angular/core';
import type { SpeechModel, SpeechModelState } from '../../core/domain';
import { SPEECH_MODEL_MANAGER } from '../../core/di/tokens';

export interface ModelRow {
  readonly model: SpeechModel;
  readonly state: SpeechModelState | null;
  readonly active: boolean;
}

export interface ModelJob {
  readonly id: string;
  readonly kind: 'download' | 'import';
  readonly percent: number;
}

/**
 * Use cases of the model settings: choose, download, import (offline) and delete models.
 * Provided by the page, not the panel, so a running job outlives closing the panel.
 */
@Injectable()
export class ModelSettingsStore {
  private readonly manager = inject(SPEECH_MODEL_MANAGER);

  readonly activeId = signal(this.manager.activeModelId());
  readonly states = signal<ReadonlyMap<string, SpeechModelState>>(new Map());
  /** The running download or import; only one at a time. */
  readonly job = signal<ModelJob | null>(null);
  /** Id whose deletion waits for confirmation. */
  readonly confirmDelete = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  /**
   * Counts finished changes (choice, download, import, delete). The page re-checks the active
   * model on every change, also when the panel was closed while a job was still running.
   */
  readonly revision = signal(0);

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
      this.activeId.set(id);
      this.revision.update((r) => r + 1);
    } catch (e) {
      this.fail(e);
    }
  }

  download(id: string): Promise<void> {
    return this.runJob(id, 'download', (p) => this.manager.download(id, p).then(() => true));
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

  private async runJob(
    id: string,
    kind: ModelJob['kind'],
    run: (onProgress: (percent: number) => void) => Promise<boolean>,
  ): Promise<void> {
    if (this.job()) return;
    this.error.set(null);
    this.confirmDelete.set(null);
    this.job.set({ id, kind, percent: 0 });
    try {
      await run((percent) => this.job.set({ id, kind, percent: Math.round(percent) }));
    } catch (e) {
      this.fail(e);
    } finally {
      this.job.set(null);
    }
    await this.refresh();
    this.revision.update((r) => r + 1);
  }

  private fail(e: unknown): void {
    const message = e instanceof Error ? e.message : String(e);
    this.error.set(errorText(message));
  }
}

/** Persian message for the plugin's error codes; unknown errors keep their text. */
export function errorText(message: string): string {
  if (message.startsWith('MISSING_FILES')) {
    return `پوشهٔ انتخاب‌شده همهٔ فایل‌های مدل را ندارد (${message.slice('MISSING_FILES: '.length)}).`;
  }
  if (message.startsWith('CHECKSUM_MISMATCH')) {
    return 'فایل‌های مدل ناقص یا خراب‌اند (بررسی SHA-256 ناموفق بود).';
  }
  if (message.startsWith('NO_SPACE')) {
    return `فضای کافی برای مدل نیست (${message.slice('NO_SPACE: '.length).replace('MB', 'مگابایت')} لازم است).`;
  }
  if (message.startsWith('DOWNLOAD_FAILED')) {
    return 'دانلود مدل ناموفق بود. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.';
  }
  if (message.startsWith('OPFS_UNSUPPORTED')) {
    return 'این مرورگر ذخیرهٔ مدل را پشتیبانی نمی‌کند. لطفاً از نسخهٔ تازهٔ Chrome، Edge یا Firefox استفاده کنید.';
  }
  return message;
}
