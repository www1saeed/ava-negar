import type { SwUpdate } from '@angular/service-worker';
import type { AvailableUpdate, UpdateChecker } from '../../core/domain';

/**
 * Web app: the service worker asks the app's own site for a new version and downloads it in the
 * background. No other service is involved; offline it finds nothing.
 */
export class PwaUpdateChecker implements UpdateChecker {
  constructor(private readonly sw: SwUpdate | null) {}

  async check(): Promise<AvailableUpdate | null> {
    if (!this.sw?.isEnabled) return null;
    try {
      // True once a new version is downloaded and ready.
      return (await this.sw.checkForUpdate()) ? { action: 'reload' } : null;
    } catch {
      return null;
    }
  }

  async activate(): Promise<void> {
    if (this.sw?.isEnabled) await this.sw.activateUpdate();
  }

  onReady(callback: (update: AvailableUpdate) => void): void {
    if (!this.sw?.isEnabled) return;
    this.sw.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') callback({ action: 'reload' });
    });
  }

  onBroken(callback: () => void): void {
    if (this.sw?.isEnabled) this.sw.unrecoverable.subscribe(() => callback());
  }
}
