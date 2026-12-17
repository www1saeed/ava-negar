import type { AvailableUpdate, UpdateChecker } from '../../core/domain';
import type { KeyValueStore } from '../platform/key-value-store';

export const LATEST_RELEASE_URL =
  'https://api.github.com/repos/www1saeed/ava-negar/releases/latest';
const LAST_CHECK = 'updates.lastCheck';
const DAY = 24 * 60 * 60 * 1000;
const TIMEOUT = 8000;

interface Release {
  readonly tag_name?: string;
  readonly html_url?: string;
  readonly draft?: boolean;
  readonly prerelease?: boolean;
  readonly assets?: readonly { readonly name?: string; readonly browser_download_url?: string }[];
}

interface Version {
  readonly numbers: readonly number[];
  /** A pre-release such as 0.2.0-rc.1. */
  readonly pre: boolean;
}

/** "v1.2.3", "1.2.3" or "1.2.3-rc.1"; null if it is no version number. */
export function parseVersion(tag: string): Version | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/.exec(tag.trim());
  return m ? { numbers: m.slice(1, 4).map(Number), pre: !!m[4] } : null;
}

/**
 * Whether a stable release is newer than the installed version. An installed pre-release
 * (0.2.0-rc.1) counts below its stable version (0.2.0); pre-release candidates are never offered.
 */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b || a.pre) return false;
  for (let i = 0; i < 3; i++) {
    if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] > b.numbers[i];
  }
  return b.pre;
}

/**
 * Android app: asks GitHub for the latest release of AVA Negar, at most once a day. The request
 * carries no data of the user (GitHub sees the IP address); offline or on any error it finds
 * nothing and the app goes on as usual.
 */
export class GithubReleaseChecker implements UpdateChecker {
  constructor(
    private readonly options: {
      readonly current: string;
      readonly prefs: KeyValueStore;
      readonly fetch?: typeof fetch;
      readonly now?: () => number;
    },
  ) {}

  async check(): Promise<AvailableUpdate | null> {
    const now = (this.options.now ?? Date.now)();
    const { prefs } = this.options;
    try {
      const last = Number((await prefs.get(LAST_CHECK)) ?? 0);
      if (now - last < DAY) return null;
      const release = await this.latest();
      // Count the day only when the answer came: offline it tries again next start.
      await prefs.set(LAST_CHECK, String(now));
      if (!release?.tag_name || release.draft || release.prerelease) return null;
      if (!isNewer(release.tag_name, this.options.current)) return null;
      const apk = release.assets?.find((a) => a.name?.endsWith('.apk'))?.browser_download_url;
      return {
        version: release.tag_name.replace(/^v/, ''),
        action: 'open',
        url: release.html_url ?? apk,
      };
    } catch {
      return null;
    }
  }

  private async latest(): Promise<Release | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);
    try {
      const response = await (this.options.fetch ?? fetch)(LATEST_RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: controller.signal,
      });
      return response.ok ? ((await response.json()) as Release) : null;
    } finally {
      clearTimeout(timer);
    }
  }
}
