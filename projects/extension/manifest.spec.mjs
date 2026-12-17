import { manifest } from './manifest.mjs';

describe('manifest', () => {
  it('uses a service worker and offscreen documents in Chrome, a background page in Firefox', () => {
    const chrome = manifest('chrome', '1.2.3');
    const firefox = manifest('firefox', '1.2.3');
    expect(chrome.background).toEqual({ service_worker: 'background.js' });
    expect(chrome.permissions).toEqual(['storage', 'offscreen']);
    expect(firefox.background).toEqual({ scripts: ['background.js'] });
    expect(firefox.permissions).toEqual(['storage']);
    expect(firefox.browser_specific_settings.gecko.id).toBe('ava-negar@1irani.com');
    expect(firefox.browser_specific_settings.gecko.data_collection_permissions).toEqual({
      required: ['none'],
    });
  });

  it('asks for no host permissions and allows only its own scripts and WebAssembly', () => {
    for (const browser of ['chrome', 'firefox']) {
      const m = manifest(browser, '1.0.0');
      expect(m.host_permissions).toBeUndefined();
      expect(m.content_security_policy.extension_pages).toBe(
        "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
      );
      expect(m.commands['toggle-dictation'].suggested_key.default).toBe('Alt+Shift+A');
    }
  });
});
