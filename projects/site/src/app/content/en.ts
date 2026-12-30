import type { SiteContent } from './types';

export const EN: SiteContent = {
  lang: 'en',
  dir: 'ltr',
  siteName: 'AVA Negar',
  nav: {
    home: 'Home',
    guide: 'Guide',
    how: 'How it works',
    algorithm: 'Algorithm',
    download: 'Download',
    about: 'About',
    privacy: 'Privacy',
    openApp: 'Open the app',
  },
  home: {
    title: 'AVA Negar – Persian speech to text, offline',
    tagline: 'Speak Persian, get clean Persian text. On your device, without the internet.',
    description:
      'Free offline Persian speech-to-text for Android, the web, iPhone (PWA) and Chrome/Edge/Firefox: dictate or convert audio, cleaned up with Negar. No cloud, no account.',
    intro:
      'AVA Negar turns Persian speech into text right on your phone or computer. No cloud, no account: what you dictate never leaves the device. The text is then cleaned up with Negar, so it comes out with proper Persian letters, half-spaces and punctuation.',
    primary: 'Start Persian dictation',
    firstRun:
      'Download the speech model in the web app. Once the app and model are available on your device, you can dictate offline.',
    secondary: 'Download: Android, iPhone, add-on',
    featuresTitle: 'Why AVA Negar',
    features: [
      {
        title: '100 % on the device',
        text: 'Recognition runs locally with sherpa-onnx. After the one-time model download it works in flight mode.',
      },
      {
        title: 'Made for Persian',
        text: 'Persian models (Shenava) with a word error rate of 12.5 % (default model, FLEURS-fa benchmark), right-to-left interface, Vazirmatn font.',
      },
      {
        title: 'Clean text',
        text: 'Negar fixes Arabic ي/ك, half-spaces, digits and punctuation. Compare raw and cleaned text word by word.',
      },
      {
        title: 'Recordings and files',
        text: 'Dictate with the microphone or convert audio files (WAV, MP3, M4A, OGG, FLAC), even hours long (up to 1 hour in the browser).',
      },
      {
        title: 'Free and open',
        text: 'Open source on GitHub. No ads, no tracking, no analytics, not even on this website.',
      },
      {
        title: 'Your choice of model',
        text: 'Pick a fast small model or a more accurate larger one; import models offline from a folder.',
      },
      {
        title: 'Smart word suggestions',
        text: 'Words the recognizer was unsure about are marked; tap one for its variants. Quick review jumps from word to word, Alt+1 … 9 picks a variant.',
      },
      {
        title: 'Learns from you',
        text: 'Picked variants and retyped words are remembered on the device and applied next time; export and import them in Negar’s format.',
      },
      {
        title: 'Colloquial to written',
        text: 'Spoken forms such as دیگه or نیومدی get their written form (دیگر, نیامدی), word by word or for the whole text at once.',
      },
      {
        title: 'Persian keyboard',
        text: 'On-screen Persian keyboard, a character bar for half-spaces and Persian digits, and any physical keyboard types Persian.',
      },
    ],
    platformsTitle: 'Platforms',
    platforms: [
      {
        title: 'Android',
        text: 'Native app with the same models and recognition on the device; signed APK on GitHub.',
      },
      {
        title: 'Web app (PWA) – also on iPhone and iPad',
        text: 'Runs in Chrome, Edge, Firefox and Safari on Windows, macOS, Linux, ChromeOS, iPhone and iPad. Install it from the browser; it works offline after the first visit.',
      },
      {
        title: 'Browser add-on',
        text: 'For Chrome, Edge and Firefox: dictate Persian into the text fields of ordinary websites, with a microphone button or Alt+Shift+A.',
      },
    ],
    faqTitle: 'Frequently asked questions',
    faq: [
      {
        q: 'Does AVA Negar work without the internet?',
        a: 'Yes. After the one-time download of a speech model, recognition, cleanup and suggestions run entirely on your device, even in flight mode.',
      },
      {
        q: 'Is it free?',
        a: 'Yes. AVA Negar is free and open source, without ads, accounts or tracking.',
      },
      {
        q: 'Can I use it on an iPhone or iPad?',
        a: 'Yes, as a web app on iOS / iPadOS 26 or newer: open it in Safari, tap Share and then “Add to Home Screen”. It then starts like an app and dictates offline. Older versions cannot store a speech model.',
      },
      {
        q: 'How accurate is the Persian recognition?',
        a: 'The default Shenava model reaches a word error rate of 12.5 % on the FLEURS-fa benchmark. Uncertain words are marked so you can check them quickly.',
      },
      {
        q: 'Can it convert audio files?',
        a: 'Yes: WAV, MP3, M4A, OGG and FLAC recordings and old ADPCM WAV files: several hours on Android, up to 1 hour in the browser.',
      },
      {
        q: 'Can I dictate into other websites?',
        a: 'Yes, with the browser add-on for Chrome, Edge and Firefox: it inserts the recognized text into the text field you are typing in.',
      },
      {
        q: 'What happens to my voice?',
        a: 'Speech recognition runs on your device without uploading audio or transcripts. The web app loads its files and checks for updates on this site. Model downloads use Hugging Face. Android checks GitHub for updates by default, and you can disable that in Settings. These services can see your IP address. If you share a transcript or paste it into a website, the destination can receive the text. One exception when sharing audio with the installed web app is described in the privacy policy.',
      },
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
            'Shenava 115M (≈152 MB): the default; in our benchmark fewer character errors than Koochik and a comparable word error rate.',
            'Shenava Koochik (≈132 MB): comparable word error rate, non-commercial use only.',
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
            'Or share a voice message from another app with AVA Negar: with the Android app, or with the installed web app in Chrome and Edge.',
            'Further recordings are added on a new line.',
          ],
        },
        {
          title: 'Clean up and share',
          list: [
            '“Auto-edit with Negar” is on by default and cleans the text as it comes in.',
            '“Compare” shows every change Negar made.',
            'AVA Negar corrects clear misspellings; words in doubt stay as heard and get a dotted underline. Tap a word to see its variants or keep it as it is. Picked variants are learned on the device and applied next time; the list, export and import (Negar’s format) are in the settings. Colloquial words (دیگه) can be kept, offered in written form or written out; the Written style button converts the whole text at once, with an undo. Next uncertain word jumps through the marked words; Alt+1 … 9 picks a variant, Alt+↓/↑ moves, Esc keeps.',
            'A pause of about two seconds starts a new paragraph (not with Whisper). This can be turned off in the settings. Numbers in words can be written in digits: turn it on there. Full stops, commas and question marks can be added, also in the settings. That needs a download of 60 MB, once, and some marks are wrong.',
            'With “Listen to words” turned on in the settings, tapping a word shows a button that plays what was said (not with Whisper).',
            'Edit freely, then copy or share the text, or save it as a text file, Word document or subtitles (.srt, from a single recording or file, not with Whisper).',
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
            'A long file is cut into pieces of at most 28 s where a sentence ends: at the longest clear pause, as speakers pause after the closing verb. The limit is 6 hours on Android and 1 hour in the browser.',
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
            'Segmentation: long audio is cut into pieces of at most 28 s, each where a sentence most likely ends: the longest clear pause before the limit, else the quietest spot, so words are rarely split.',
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
            'Shenava 115M: NeMo transducer, 115 M parameters, fine-tuned for numbers, int8 encoder, word error rate 12.5 % on FLEURS-fa. Apache-2.0.',
            'Shenava Koochik: 114 M parameters, int8, word error rate 13.2 %.',
            'Shenava Rizeh: 32 M parameters, int8, word error rate 17.4 %.',
            'Whisper small: multilingual (MIT); bigger and weaker on Persian.',
            'The Koochik and Rizeh exports are licensed cc-by-nc-4.0: non-commercial use only.',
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
    algorithm: {
      title: 'The algorithm, visually',
      lead: 'Each step from voice to text, with live demos: how long audio is cut at the end of a sentence, and how uncertain words are found.',
      sections: [],
    },
    download: {
      title: 'Download',
      lead: 'Use AVA Negar on Android, in the browser, on iPhone and iPad as a web app, or as a browser add-on.',
      sections: [
        {
          title: 'Android',
          paragraphs: [
            'Download the signed APK directly from the latest release on GitHub; SHA256SUMS.txt next to it lets you check the file. The app tells you when a newer version is out.',
          ],
        },
        {
          title: 'Web app',
          paragraphs: [
            'No installation needed: open the app in the browser and install it from there if you like.',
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
            'sherpa-onnx: Apache-2.0; ONNX Runtime: MIT.',
            'Shenava models: cc-by-nc-4.0 (non-commercial); Whisper: MIT; punctuation model: Apache-2.0.',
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
    privacy: {
      title: 'Privacy policy',
      lead: 'AVA Negar (Android app, web app and browser add-on) collects no personal data. Your voice and your text are processed on your device only. Effective 30 December 2026.',
      sections: [
        {
          title: 'In short',
          list: [
            'No account, no ads, no analytics, no tracking, no cookies.',
            'Speech recognition and text correction run on your device. Ava Negar does not upload audio or transcripts for processing.',
            'There is no server of ours that receives data.',
          ],
        },
        {
          title: 'Microphone and audio files',
          paragraphs: [
            'The microphone is used only while you record. In the Android app a recording goes on while the screen is locked or another app is open, until you stop it; a notification shows it if you allow notifications. The audio is turned into text on the device and never leaves it. In the browser it stays in memory and is then discarded. The Android app writes the recording to its private cache while it is turned into text and deletes it afterwards; if that fails or the app is closed before, it stays there and the app offers it again until it has become text, you discard it or the app’s cache is cleared. If you turn on “Listen to words”, the audio stays on the device while its text is in the editor: in memory in the browser, in the private cache in the Android app. It goes when you clear the whole text, turn this off or close the app, at the latest when the app starts again. Your own audio files stay untouched. Audio files you convert, also those shared from other apps, are read on the device and are not uploaded. What you share with the installed web app waits in the browser’s storage until the conversion has ended or you decline. If you clear the site’s data but keep the app installed, open the app once and wait half a minute before you share again: until then the browser would send the file to the server of this website (GitHub Pages).',
          ],
        },
        {
          title: 'Text, settings and learned corrections',
          paragraphs: [
            'The app stores settings, downloaded models and learned corrections in app or browser storage. It also keeps the text in the editor there, so a restart does not lose it; the clear button removes it. Android system backup and device-to-device transfer leave this text out. You can delete models and learned corrections in the settings. To remove local settings, clear the app or site data in your device or browser settings, or uninstall the Android app or browser add-on. Existing Google cloud backups follow Google’s retention rules. When Android system backup is enabled, eligible app data such as settings and learned corrections may be included in a system backup. The models directory is also eligible for backup or device-to-device transfer. It contains downloaded models and may temporarily hold a hotword file with user-entered terms or terms from learned corrections. If eligible app data exceeds the 25 MB per-app Google cloud backup limit, Android skips that cloud backup. Device-to-device transfer can still include the models directory. The temporary recording cache is excluded from Android Auto Backup.',
            'You can copy a transcript to the clipboard or share it through your device’s share sheet where supported. The destination app can process the text it receives. You can also save it as a text file, Word document or subtitles. On Android, the file for the share sheet stays in the app’s temporary cache until the next export or the next start of the app.',
          ],
        },
        {
          title: 'Network connections',
          paragraphs: [
            'After setup, recognition works offline. Loading the site, downloading models and checking for updates use the following connections. These requests carry no audio or transcript content.',
          ],
          list: [
            'Speech models are downloaded from Hugging Face (huggingface.co) when you choose to download one. The same goes for the model that adds punctuation, when you turn that on.',
            'The Android app from the APK download asks GitHub (api.github.com) whether a new version exists, when it opens; you can turn this off in the settings. A version installed from Google Play does not ask GitHub; Google Play updates it.',
            'The website and web app are hosted on GitHub Pages. The web app’s service worker checks the same site for updates and downloads new app files.',
            'These providers receive your IP address and the usual technical request data, as with any download, and process them under their own privacy policies (Hugging Face, GitHub).',
          ],
        },
        {
          title: 'Browser add-on',
          paragraphs: [
            'The add-on adds a microphone button to text fields and inserts the recognized text into the field you are typing in. To decide whether a space is needed before the new text and whether an added punctuation mark fits after it, it reads the text of that field around the cursor, on your device only; it does not store or send it, nor any other content of websites. Permissions: “storage” for your settings, “offscreen” (Chrome/Edge) to record in the background, and a content script on web pages for the field button. The add-on declares that it collects no data.',
            'The destination website and its scripts can read or transmit the text inserted into its field.',
          ],
        },
        {
          title: 'Android permissions',
          list: [
            'RECORD_AUDIO: to record your voice for recognition on the device.',
            'FOREGROUND_SERVICE and FOREGROUND_SERVICE_MICROPHONE: so that a recording you have started goes on while the screen is locked or another app is open.',
            'POST_NOTIFICATIONS: for the notification that shows a running recording and can stop it. Recording works without it.',
            'INTERNET: only for the model download and the update check described above (not in the version from Google Play).',
          ],
        },
        {
          title: 'Children',
          paragraphs: ['AVA Negar collects no data from anyone, including children.'],
        },
        {
          title: 'Changes and contact',
          paragraphs: [
            'Changes to this policy are published on this page. Questions: open an issue on GitHub (github.com/www1saeed/ava-negar/issues). Responsible: Saeed Hatami.',
          ],
        },
      ],
    },
  },
  download: {
    apk: 'Download the Android APK',
    apkRelease: 'All files and checksums on GitHub',
    apkPending: 'The Android APK comes with the first release. Until then, use the web app.',
    web: 'Open the web app',
    stores: 'A store link for the Android app will appear here once it is published there.',
    iosTitle: 'iPhone and iPad: install the web app',
    iosLead:
      'AVA Negar runs on iPhone and iPad with iOS / iPadOS 26 or newer as a web app (PWA) – no App Store needed, and it works offline.',
    iosSteps: [
      'Make sure the device runs iOS / iPadOS 26 or newer, then open ⁦ava.1irani.com/app/⁩ in Safari.',
      'Tap the Share button and choose “Add to Home Screen”.',
      'Start AVA Negar from the home screen and download a speech model once; after that it dictates without the internet.',
    ],
    androidTitle: 'Android: install the APK',
    androidLead:
      'The app is not on Google Play yet: you install the signed APK (about 115 MB, Android 8 or newer) directly from here.',
    androidSteps: [
      'Tap “Download the Android APK” above and wait until the download is complete.',
      'Open the downloaded file ava-negar.apk from the notification or from the Downloads folder.',
      'If Android asks, allow your browser or file manager to install apps (“Install unknown apps”) and go back.',
      'If Play Protect warns that it does not know the app, choose “More details” and then “Install anyway”.',
      'Open AVA Negar and download a speech model once (Shenava Rizeh, 38 MB, is the smallest); after that it dictates without the internet.',
      'Updates: the app tells you when a new version is out. Install the new APK the same way over the old one; your settings and models stay.',
    ],
  },
  addon: {
    title: 'Browser add-on for Chrome, Edge and Firefox',
    lead: 'Dictate Persian into the text fields of ordinary websites (text boxes, text areas and editable fields; not password fields): with the microphone button at the field, the shortcut Alt+Shift+A or the toolbar button. Recognition runs on your computer like in the app.',
    steps: [
      'Open the store of your browser with one of the buttons above and add AVA Negar.',
      'Open the settings of the add-on: click its icon in the toolbar (it may be behind the puzzle piece), then “Settings”. Download a speech model there, once.',
      'Allow the microphone on the same page.',
      'Click into a text field, then on the microphone button in it, or press Alt+Shift+A. Speak Persian and click again: the text appears in the field. In Firefox a small window shows the recording; you can stop it there too.',
    ],
    imageAlt:
      'A message on a website, dictated in Persian, with the microphone button in the text field',
    trademarks:
      'The names and logos of Chrome, Edge, Firefox and Android belong to their owners. AVA Negar is not affiliated with them.',
    more: 'How to install it',
  },
  footer: {
    privacy: 'Privacy policy',
    sister: 'Sister project: Negar',
    sisterText: 'Pinglish → Persian converter',
    source: 'Source code',
    license: 'No ads, no tracking.',
    madeBy: 'Made by',
    author: 'Saeed Hatami',
  },
};
