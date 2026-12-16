import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.avanegar.app',
  appName: 'آوا نگار',
  webDir: 'dist/ava/browser',
  android: {
    // No remote content: the WebView only serves the bundled app.
    allowMixedContent: false,
  },
};

export default config;
