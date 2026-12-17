import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { UPDATE_CHECKER } from '../../core/di/tokens';
import type { AvailableUpdate } from '../../core/domain';
import { AppSettings } from '../../core/settings/app-settings';

/** Where the editor text waits during a reload into the new version. */
export const CARRY_OVER = 'ava.carryOver';

/**
 * Looks for a newer version when the app opens (and when the web app comes back to the front),
 * if the setting allows it. Never blocks or slows the start; offline it finds nothing.
 */
@Injectable({ providedIn: 'root' })
export class UpdateStore {
  private readonly checker = inject(UPDATE_CHECKER);
  private readonly settings = inject(AppSettings);
  private readonly document = inject(DOCUMENT);
  private started = false;
  /** Put off for this session: a late answer does not bring it back. */
  private dismissed = false;
  private running: Promise<void> | null = null;

  readonly available = signal<AvailableUpdate | null>(null);
  /** The cached web app is broken: only a reload helps. */
  readonly broken = signal(false);

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.checker.onBroken?.(() => this.broken.set(true));
    this.checker.onReady?.((update) => this.offer(update));
    this.document.addEventListener('visibilitychange', () => {
      if (this.document.visibilityState === 'visible') void this.check();
    });
    await this.check();
  }

  /** Not now: the notice goes away until the next start. */
  dismiss(): void {
    this.dismissed = true;
    this.available.set(null);
  }

  /** Switches to a downloaded web version; the page reloads afterwards. */
  async activate(): Promise<void> {
    await this.checker.activate?.();
  }

  /** One check at a time: a check while another runs joins it. */
  private check(): Promise<void> {
    this.running ??= this.run().finally(() => (this.running = null));
    return this.running;
  }

  private async run(): Promise<void> {
    await this.settings.ready;
    if (!this.settings.updates() || this.available() || this.dismissed) return;
    const update = await this.checker.check();
    if (update) this.offer(update);
  }

  private offer(update: AvailableUpdate): void {
    if (this.settings.updates() && !this.dismissed) this.available.set(update);
  }
}
