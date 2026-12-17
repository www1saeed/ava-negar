import { Subject } from 'rxjs';
import type { SwUpdate } from '@angular/service-worker';
import { memoryStore } from '../platform/key-value-store';
import {
  GithubReleaseChecker,
  isNewer,
  LATEST_RELEASE_URL,
  parseVersion,
} from './github-release-checker';
import { PwaUpdateChecker } from './pwa-update-checker';

const DAY = 24 * 60 * 60 * 1000;

function release(body: object, ok = true) {
  return vi.fn(async () => ({ ok, json: async () => body }) as Response);
}

describe('version numbers', () => {
  it('compares release tags with the app version', () => {
    expect(parseVersion('v1.2.3')).toEqual({ numbers: [1, 2, 3], pre: false });
    expect(parseVersion('0.2.0-rc.1')).toEqual({ numbers: [0, 2, 0], pre: true });
    expect(parseVersion('1.2')).toBeNull();
    expect(isNewer('v0.2.0', '0.1.9')).toBe(true);
    expect(isNewer('v0.10.0', '0.9.0')).toBe(true);
    expect(isNewer('v0.1.0', '0.1.0')).toBe(false);
    expect(isNewer('v0.1.0', '0.2.0')).toBe(false);
    expect(isNewer('nightly', '0.1.0')).toBe(false);
    // An installed pre-release sees its stable release and later ones, never other pre-releases.
    expect(isNewer('v0.2.0', '0.2.0-rc.1')).toBe(true);
    expect(isNewer('v0.3.0', '0.2.0-rc.1')).toBe(true);
    expect(isNewer('v0.1.9', '0.2.0-rc.1')).toBe(false);
    expect(isNewer('v0.2.0-rc.2', '0.2.0-rc.1')).toBe(false);
  });
});

describe('GithubReleaseChecker', () => {
  const latest = {
    tag_name: 'v0.2.0',
    html_url: 'https://github.com/www1saeed/ava-negar/releases/tag/v0.2.0',
    assets: [{ name: 'ava-negar-0.2.0.apk', browser_download_url: 'https://x/app.apk' }],
  };

  it('offers a newer release with its page', async () => {
    const fetch = release(latest);
    const checker = new GithubReleaseChecker({ current: '0.1.0', prefs: memoryStore(), fetch });
    expect(await checker.check()).toEqual({
      version: '0.2.0',
      action: 'open',
      url: latest.html_url,
    });
    expect(fetch).toHaveBeenCalledWith(LATEST_RELEASE_URL, expect.anything());
  });

  it('finds nothing for the same version, drafts and pre-releases', async () => {
    for (const [body, current] of [
      [latest, '0.2.0'],
      [{ ...latest, prerelease: true }, '0.1.0'],
      [{ ...latest, draft: true }, '0.1.0'],
    ] as const) {
      const checker = new GithubReleaseChecker({
        current,
        prefs: memoryStore(),
        fetch: release(body),
      });
      expect(await checker.check()).toBeNull();
    }
  });

  it('asks at most once a day, and tries again after a day', async () => {
    const prefs = memoryStore();
    const fetch = release(latest);
    let now = 1_000_000_000_000;
    const checker = new GithubReleaseChecker({ current: '0.1.0', prefs, fetch, now: () => now });
    await checker.check();
    now += DAY - 1;
    expect(await checker.check()).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    now += 1;
    expect(await checker.check()).not.toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('finds nothing offline or on errors, and tries again next start', async () => {
    const prefs = memoryStore();
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const checker = new GithubReleaseChecker({ current: '0.1.0', prefs, fetch: offline });
    expect(await checker.check()).toBeNull();
    expect(await prefs.get('updates.lastCheck')).toBeNull();
    const failing = new GithubReleaseChecker({
      current: '0.1.0',
      prefs: memoryStore(),
      fetch: release({}, false),
    });
    expect(await failing.check()).toBeNull();
  });
});

describe('PwaUpdateChecker', () => {
  function sw(found: boolean | Error, enabled = true) {
    const unrecoverable = new Subject<unknown>();
    const versionUpdates = new Subject<{ type: string }>();
    return {
      unrecoverable,
      versionUpdates,
      update: {
        isEnabled: enabled,
        checkForUpdate: vi.fn(async () => {
          if (found instanceof Error) throw found;
          return found;
        }),
        activateUpdate: vi.fn(async () => true),
        unrecoverable,
        versionUpdates,
      } as unknown as SwUpdate,
    };
  }

  it('reports a downloaded version, which a reload starts', async () => {
    const { update } = sw(true);
    const checker = new PwaUpdateChecker(update);
    expect(await checker.check()).toEqual({ action: 'reload' });
    await checker.activate();
    expect(update.activateUpdate).toHaveBeenCalled();
  });

  it('finds nothing without a service worker, without news or offline', async () => {
    expect(await new PwaUpdateChecker(null).check()).toBeNull();
    expect(await new PwaUpdateChecker(sw(true, false).update).check()).toBeNull();
    expect(await new PwaUpdateChecker(sw(false).update).check()).toBeNull();
    expect(await new PwaUpdateChecker(sw(new Error('offline')).update).check()).toBeNull();
  });

  it('reports a version the service worker made ready on its own', () => {
    const { update, versionUpdates } = sw(false);
    const ready = vi.fn();
    new PwaUpdateChecker(update).onReady(ready);
    versionUpdates.next({ type: 'VERSION_DETECTED' });
    expect(ready).not.toHaveBeenCalled();
    versionUpdates.next({ type: 'VERSION_READY' });
    expect(ready).toHaveBeenCalledWith({ action: 'reload' });
  });

  it('reports a broken cache', () => {
    const { update, unrecoverable } = sw(false);
    const broken = vi.fn();
    new PwaUpdateChecker(update).onBroken(broken);
    unrecoverable.next({ type: 'UNRECOVERABLE_STATE' });
    expect(broken).toHaveBeenCalled();
  });
});
