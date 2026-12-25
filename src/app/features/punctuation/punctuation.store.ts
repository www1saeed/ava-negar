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
  /** Why it is off although the user wanted it. */
  readonly problem = signal<'download' | 'missing' | 'unusable' | null>(null);
  private wanted = false;
  private download?: AbortController;
  private running?: Promise<void>;

  /** Looks whether the model is there. A browser short of space may have deleted it. */
  async refresh(): Promise<void> {
    if (!this.supported) return;
    await this.settings.ready;
    try {
      this.installed.set(await this.punctuator!.installed());
    } catch (e) {
      console.warn(e); // Storage not readable now: that says nothing about the model.
      return;
    }
    if (this.installed() || !this.settings.punctuation()) return;
    this.settings.setPunctuation(false);
    this.problem.set('missing');
  }

  /** Turning it on downloads the model first; turning it off meanwhile cancels that. */
  async setEnabled(on: boolean): Promise<void> {
    this.problem.set(null);
    this.wanted = on;
    if (!on) {
      this.download?.abort();
      this.punctuator?.stop();
      this.settings.setPunctuation(false);
      return;
    }
    // A download that is being cancelled ends first.
    if (this.download?.signal.aborted) await this.running;
    if (this.running || !this.wanted) return this.running;
    this.running = this.turnOn((this.download = new AbortController()).signal);
    await this.running;
  }

  private async turnOn(signal: AbortSignal): Promise<void> {
    try {
      await this.refresh();
      if (!this.installed() && !signal.aborted) {
        this.progress.set(0);
        await this.punctuator!.download((p) => this.progress.set(Math.round(p)), signal);
        this.installed.set(true);
      }
      if (!signal.aborted) this.settings.setPunctuation(true);
    } catch (e) {
      await this.refresh();
      if (!isDownloadCancelled(e) && !signal.aborted) {
        console.warn(e);
        this.problem.set(this.installed() ? 'unusable' : 'download');
      }
    } finally {
      this.progress.set(null);
      this.download = undefined;
      this.running = undefined;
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
      void this.refresh();
      return text;
    }
  }
}
