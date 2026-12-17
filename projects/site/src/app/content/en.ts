import type { SiteContent } from './types';

export const EN: SiteContent = {
  lang: 'en',
  dir: 'ltr',
  languageName: 'English',
  siteName: 'AVA Negar',
  nav: {
    home: 'Home',
    guide: 'Guide',
    how: 'How it works',
    download: 'Download',
    about: 'About',
    openApp: 'Open the app',
  },
  home: {
    title: 'AVA Negar – Persian speech to text, offline',
    tagline: 'Speak Persian, get clean Persian text. On your device, without the internet.',
    intro:
      'AVA Negar turns Persian speech into text right on your phone or computer. No cloud, no account, no upload: your voice never leaves the device. The text is then cleaned up with Negar, so it comes out with proper Persian letters, half-spaces and punctuation.',
    primary: 'Open the online app',
    secondary: 'Download for Android',
    featuresTitle: 'Why AVA Negar',
    features: [
      {
        title: '100 % on the device',
        text: 'Recognition runs locally with sherpa-onnx. After the one-time model download it works in flight mode.',
      },
      {
        title: 'Made for Persian',
        text: 'Persian models (Shenava) with a word error rate of about 10 %, right-to-left interface, Vazirmatn font.',
      },
      {
        title: 'Clean text',
        text: 'Negar fixes Arabic ي/ك, half-spaces, digits and punctuation. Compare raw and cleaned text word by word.',
      },
      {
        title: 'Recordings and files',
        text: 'Dictate with the microphone or convert audio files (WAV, MP3, M4A, OGG, FLAC) up to 30 minutes.',
      },
      {
        title: 'Free and open',
        text: 'Open source on GitHub. No ads, no tracking, no analytics, not even on this website.',
      },
      {
        title: 'Your choice of model',
        text: 'Pick a fast small model or a more accurate larger one; import models offline from a folder.',
      },
    ],
    platformsTitle: 'Platforms',
    platforms: [
      {
        title: 'Web app',
        text: 'Runs in Chrome, Edge and Firefox, installable as an app, works offline after the first visit.',
      },
      { title: 'Android', text: 'Native app with the same models; signed APK on GitHub.' },
      { title: 'Coming later', text: 'iOS and browser add-ons for dictating into any text field.' },
    ],
  },
  pages: {
    guide: {
      title: 'Guide',
      lead: 'From the first start to clean text in a few steps.',
      sections: [
        {
          title: 'Install the web app',
          steps: [
            'Open ava.1irani.com/app/ in Chrome, Edge or Firefox.',
            'Desktop: click the install icon in the address bar. Android: menu → “Install app”. iPhone: Share → “Add to Home Screen”.',
            'After the first visit the app also opens without the internet.',
          ],
        },
        {
          title: 'Get a speech model',
          paragraphs: [
            'The recognizer needs a Persian model once. Open “Models” and download one; the app checks every file against its SHA-256 checksum.',
          ],
          list: [
            'Shenava Koochik (≈132 MB): the most accurate, recommended on computers.',
            'Shenava Rizeh (≈38 MB): fast and small, good for phones.',
            'Whisper small (≈375 MB): multilingual, MIT licence, less accurate for Persian.',
            'Without internet: copy the model files to the device and use “Import from folder”.',
          ],
        },
        {
          title: 'Dictate and convert',
          steps: [
            'Tap the microphone, speak, and tap again to stop. The text appears in the editor.',
            'Or choose “Convert audio file” and pick a recording.',
            'Further recordings are added on a new line.',
          ],
        },
        {
          title: 'Clean up and share',
          list: [
            '“Auto-edit with Negar” is on by default and cleans the text as it comes in.',
            '“Compare raw and edited text” shows every change Negar made.',
            'As in Negar, AVA Negar shows the most likely spelling of misheard words; words in doubt get a dotted underline. Tap a word to see its variants or keep it as it is. Picked variants are learned on the device and applied next time; the list, export and import (Negar’s format) are in the settings. Colloquial words (دیگه) can be kept, offered in written form or written out; the Written language button converts the whole text at once, with an undo. Next uncertain word jumps through the marked words; Alt+1 … 9 picks a variant, Alt+↓/↑ moves, Esc keeps.',
            'Edit freely, then copy or share the text.',
            'The interface speaks Persian, English or German (chosen in the settings, the gear button at the top, together with Negar, word suggestions and the keyboard); “About” shows the version and links back to this website. The editor always stays Persian.',
          ],
        },
        {
          title: 'Typing Persian',
          list: [
            'Computer: “Persian keyboard” below the editor opens an on-screen keyboard with the standard Persian layout (ISIRI 9147), including a half-space key and Persian or Latin digits.',
            'Tick “Computer keyboard types Persian too” to type Persian on any keyboard layout; Shift+Space gives a half-space. Shortcuts such as Ctrl+C keep working.',
            'Phone and Android app: while you edit, a slim bar above the system keyboard offers the half-space, « » ؟ ، ؛ ـ and converts digits between Persian and Latin.',
            'Every key types at the cursor and replaces a selection; undo works as usual.',
          ],
        },
        {
          title: 'Install on Android',
          steps: [
            'Download the latest APK from the download page.',
            'Open it and allow installing from this source when Android asks.',
            'Start AVA Negar and download or import a model.',
          ],
        },
        {
          title: 'Troubleshooting',
          list: [
            'No microphone: allow microphone access in the browser or Android settings.',
            '“Not enough space”: free up storage or choose the smaller model.',
            'Old browser: model storage needs a current Chrome, Edge or Firefox.',
            'A long file is cut into pieces of at most 30 s at pauses; the limit is 30 minutes.',
          ],
        },
      ],
    },
    how: {
      title: 'How it works',
      lead: 'What happens between your voice and the text – all of it on your device.',
      sections: [
        {
          title: 'The pipeline',
          steps: [
            'Audio: the microphone recording or audio file is decoded and converted to 16 kHz mono.',
            'Segmentation: long audio is cut into pieces of at most 30 s, each at the quietest spot near the limit, so words are rarely split.',
            'Recognition: sherpa-onnx runs the chosen model (NeMo CTC or Whisper) and returns the raw text.',
            'Cleanup: Negar applies Persian orthography and Virastar rules: ي→ی, ك→ک, half-spaces, Persian digits, punctuation.',
          ],
        },
        {
          title: 'Where it runs',
          list: [
            'Android: the native sherpa-onnx library inside the app.',
            'Browser: sherpa-onnx compiled to WebAssembly, in a Web Worker so the page stays responsive.',
            'Either way nothing is sent anywhere. The only network use is the one-time model download, which an offline import can replace.',
          ],
        },
        {
          title: 'The models',
          list: [
            'Shenava Koochik: 114 M parameters, int8, word error rate 10.6 % on FLEURS-fa.',
            'Shenava Rizeh: 32 M parameters, int8, word error rate 14.5 %.',
            'Whisper small: multilingual (MIT); bigger and weaker on Persian.',
            'The Shenava exports are licensed cc-by-nc-4.0: non-commercial use only.',
          ],
        },
        {
          title: 'Integrity and privacy',
          list: [
            'Every model file is checked against its SHA-256 while it streams in; a model counts as installed only when all files pass.',
            'In the browser, models live in the private file system of this site (OPFS).',
            'The app loads nothing from foreign servers: fonts and code are bundled, a Content Security Policy enforces it.',
          ],
        },
      ],
    },
    download: {
      title: 'Download',
      lead: 'Use AVA Negar in the browser or install it on Android.',
      sections: [
        {
          title: 'Android',
          paragraphs: [
            'Signed APK files are published with every release on GitHub. Google Play will follow.',
          ],
        },
        {
          title: 'Web app',
          paragraphs: [
            'No installation needed: open the app in the browser and install it from there if you like.',
          ],
        },
        {
          title: 'iPhone and browser add-ons',
          paragraphs: [
            'An iOS version and add-ons for Chrome and Firefox are planned. Until then the web app works on iPhones too.',
          ],
        },
      ],
    },
    about: {
      title: 'About',
      lead: 'AVA Negar is an open-source project for offline Persian speech recognition.',
      sections: [
        {
          title: 'Sister project: Negar',
          paragraphs: [
            'Negar converts Pinglish (Persian written in Latin letters) into Persian script and cleans up Persian text. AVA Negar uses its cleanup rules through the npm package @1irani/negar.',
          ],
        },
        {
          title: 'Licences',
          list: [
            'AVA Negar: see the repository on GitHub.',
            'sherpa-onnx: Apache-2.0.',
            'Shenava models: cc-by-nc-4.0 (non-commercial); Whisper: MIT.',
            'Vazirmatn font: SIL Open Font License.',
          ],
        },
        {
          title: 'Feedback',
          paragraphs: [
            'Found a bug or have an idea? Open an issue on GitHub – in Persian, English or German.',
          ],
        },
      ],
    },
  },
  download: {
    apk: 'Latest APK on GitHub',
    apkPending: 'The Android APK comes with the first release. Until then, use the web app.',
    web: 'Open the web app',
    stores: 'Store links will appear here once the app is published.',
  },
  footer: {
    sister: 'Sister project: Negar',
    sisterText: 'Pinglish → Persian converter',
    source: 'Source code',
    license: 'No ads, no tracking.',
    madeBy: 'Made by',
    author: 'Saeed Hatami',
  },
};
