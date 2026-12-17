/** A newer version of the app. */
export interface AvailableUpdate {
  /** The new version number, when the source knows it (e.g. "0.2.0"). */
  readonly version?: string;
  /**
   * reload: the new version is already on the device (web app) and starts with a reload.
   * open: the new version is published; `url` leads to it (Android app).
   */
  readonly action: 'reload' | 'open';
  readonly url?: string;
}

/**
 * Finds out whether a newer version exists. Never needed for the app to work: offline or on any
 * error it simply finds nothing.
 */
export interface UpdateChecker {
  check(): Promise<AvailableUpdate | null>;
  /** For `reload` updates: switch to the new version before reloading. */
  activate?(): Promise<void>;
  /** Called when a new version got ready on its own (the web app's service worker checks too). */
  onReady?(callback: (update: AvailableUpdate) => void): void;
  /** Called when the cached web app is broken and only a reload helps. */
  onBroken?(callback: () => void): void;
}
