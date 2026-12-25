import { inject, Injectable, signal } from '@angular/core';
import { PUNCTUATOR } from '../../core/di/tokens';
import { isDownloadCancelled } from '../../core/domain';
import { AppSettings } from '../../core/settings/app-settings';

/** Punctuation marks in new text: the setting, and the model it needs. */
@Injectable({ providedIn: 'root' })
export class PunctuationStore {
  /** Missing in tests that are about something else. */
  private readonly punctuator = inject(PUNCTUATOR, { optional: true });
  private readonly settings = inject(AppSettings);

  readonly supported = this.punctuator?.supported ?? false;
  readonly megabytes = Math.round((this.punctuator?.sizeBytes ?? 0) / 1e6);
  readonly installed = signal(false);
  /** Percent while the model is downloaded, otherwise null. */
  readonly progress = signal<number | null>(null);
  readonly failed = signal(false);
  private download?: AbortController;

  async refresh(): Promise<void> {
    this.installed.set(this.supported && (await this.punctuator!.installed().catch(() => false)));
  }

  /** Turning it on downloads the model first; turning it off meanwhile cancels that. */
  async setEnabled(on: boolean): Promise<void> {
    this.failed.set(false);
    if (!on) {
      this.download?.abort();
      this.settings.setPunctuation(false);
      return;
    }
    if (this.download) return;
    const download = (this.download = new AbortController());
    try {
      await this.refresh();
      if (!this.installed() && !download.signal.aborted) {
        this.progress.set(0);
        await this.punctuator!.download((p) => this.progress.set(Math.round(p)), download.signal);
        this.installed.set(true);
      }
      if (!download.signal.aborted) this.settings.setPunctuation(true);
    } catch (e) {
      if (!isDownloadCancelled(e)) {
        console.warn(e);
        this.failed.set(true);
      }
      await this.refresh();
    } finally {
      this.progress.set(null);
      this.download = undefined;
    }
  }

  async remove(): Promise<void> {
    this.settings.setPunctuation(false);
    await this.punctuator!.remove().catch((e: unknown) => console.warn(e));
    await this.refresh();
  }

  /** The text with marks, or as it is where they are off or fail: the words matter more. */
  async punctuate(text: string): Promise<string> {
    if (!this.settings.punctuation() || !this.supported) return text;
    try {
      const marked = await this.punctuator!.punctuate(text);
      return this.settings.punctuation() ? marked : text;
    } catch (e) {
      console.warn(e);
      return text;
    }
  }
}
