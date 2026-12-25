// The service worker of the web app: Angular's, and before it the audio other apps share with the
// installed app. The browser posts it to `share` (see share_target in manifest.webmanifest), which
// no server answers. It waits in a cache of its own until the page takes it (takeSharedAudio in
// plugins/capacitor-offline-asr/src/web.ts); nothing leaves the device.
const SHARE = new URL('share', self.registration.scope).href;

self.addEventListener('fetch', (event) => {
  const { method, url } = event.request;
  if (method !== 'POST' || url.split(/[?#]/)[0] !== SHARE) return;
  // Not for Angular's listener.
  event.stopImmediatePropagation();
  event.respondWith(
    keep(event.request).then(
      () => open('shared'),
      () => open('shared=failed'),
    ),
  );
});

/** Shows the app; 303 turns the post into a normal visit. */
const open = (query) => Response.redirect(`${self.registration.scope}?${query}`, 303);

async function keep(request) {
  const form = await request.formData();
  const files = form.getAll('audio').filter((file) => typeof file !== 'string' && file.size);
  if (!files.length) throw new Error('Nothing was shared');
  const cache = await caches.open('shared-audio');
  for (const [i, file] of files.entries()) {
    const headers = {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    };
    await cache.put(`${SHARE}/${Date.now()}-${i}`, new Response(file, { headers }));
  }
}

importScripts('ngsw-worker.js');
