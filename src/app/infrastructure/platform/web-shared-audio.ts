import type { PickedAudioFile } from '../../core/domain';

/** Where `public/share-worker.js` keeps what other apps share with the installed web app. */
const CACHE = 'shared-audio';

/**
 * The shared files that wait, oldest first. Each stays in the cache until it is released, so a
 * page that is loaded again, or closed before the speech model is there, offers it again.
 */
export async function sharedAudio(): Promise<PickedAudioFile[]> {
  if (typeof caches === 'undefined' || !(await caches.has(CACHE))) return [];
  const cache = await caches.open(CACHE);
  const files: PickedAudioFile[] = [];
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    if (!response) continue; // Released in another tab just now.
    const file = await response.blob().catch((e: unknown) => {
      console.warn(e);
      return null;
    });
    if (!file) {
      // Damaged storage: it would never become readable, and stand in the way at every start.
      await cache.delete(request);
      continue;
    }
    const uri = URL.createObjectURL(file);
    files.push({
      uri,
      name: decodeURIComponent(response.headers.get('X-File-Name') ?? '') || 'audio',
      sizeBytes: file.size,
      release: () => {
        URL.revokeObjectURL(uri);
        cache.delete(request).catch((e: unknown) => console.warn(e));
      },
    });
  }
  return files;
}

/** True if the visit comes from a share that could not be kept. Says so only once. */
export function shareFailed(): boolean {
  const page = new URL(location.href);
  const shared = page.searchParams.get('shared');
  if (shared === null) return false;
  // Not again when the page is loaded again.
  page.searchParams.delete('shared');
  history.replaceState(history.state, '', page);
  return shared === 'failed';
}
