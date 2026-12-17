/**
 * The add-on's manifest (Manifest V3) for Chrome/Edge and Firefox. Differences: Chrome runs the
 * background as a service worker and records in an offscreen document; Firefox runs a background
 * page and records in a small window, and needs an add-on id.
 */
export function manifest(browser, version) {
  const chrome = browser === 'chrome';
  return {
    manifest_version: 3,
    name: '__MSG_name__',
    description: '__MSG_description__',
    default_locale: 'en',
    version,
    icons: { 48: 'icons/icon-192x192.png', 128: 'icons/icon-192x192.png' },
    action: { default_popup: 'popup.html', default_icon: { 48: 'icons/icon-192x192.png' } },
    options_ui: { page: 'options.html', open_in_tab: true },
    background: chrome ? { service_worker: 'background.js' } : { scripts: ['background.js'] },
    permissions: chrome ? ['storage', 'offscreen'] : ['storage'],
    content_scripts: [
      { matches: ['<all_urls>'], js: ['content.js'], all_frames: true, run_at: 'document_idle' },
    ],
    commands: {
      'toggle-dictation': {
        suggested_key: { default: 'Alt+Shift+A' },
        description: '__MSG_toggle__',
      },
    },
    // WebAssembly for the recognizer; nothing is loaded from outside the add-on.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    ...(chrome
      ? { minimum_chrome_version: '116' }
      : {
          browser_specific_settings: {
            gecko: {
              id: 'ava-negar@1irani.com',
              strict_min_version: '128.0',
              // Required by addons.mozilla.org: the add-on collects and sends no data.
              data_collection_permissions: { required: ['none'] },
            },
          },
        }),
  };
}
