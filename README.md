# آوا نگار – AVA Negar

**English** · [Deutsch](docs/README.de.md) · [فارسی](docs/README.fa.md)

Offline speech recognition for Persian: speak, transcribe on the device, and clean up the text
automatically with [Negar](https://github.com/www1saeed/negar) (Virastar rules: half-spaces,
Persian instead of Arabic glyphs, punctuation, digits). No cloud, no CDN: the app works in airplane
mode.

The [latest release](https://github.com/www1saeed/ava-negar/releases/latest) is available on GitHub.

Website and online app: **https://ava.1irani.com** (guides, how it works, downloads; the app is at
[`/app/`](https://ava.1irani.com/app/)). Sister project: [Negar](https://negar.1irani.com/), the
Pinglish → Persian converter.

## Getting started

1. Open the [web app](https://ava.1irani.com/app/) in a browser with WebAssembly, Web Workers and origin-private file storage (OPFS), or install the signed APK from the [GitHub release](https://github.com/www1saeed/ava-negar/releases/latest) on Android 8.0 or later. On iPhone and iPad, use Safari on iOS or iPadOS 26 or later and tap **Share**, then **Add to Home Screen**. To dictate into text fields of websites on a computer, install the [browser add-on](#browser-add-on) for [Chrome](https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf), [Edge](https://microsoftedge.microsoft.com/addons/detail/eidddpadcelcgigafagghpahojpabnop) or [Firefox](https://addons.mozilla.org/firefox/addon/ava/).
2. Open **Models** and download a model once, or import its catalog files from local storage. The default Shenava 115M files need about 152 MB of storage. Shenava Koochik uses about 132 MB, Shenava Rizeh about 38 MB and Whisper Small about 375 MB. The app and recognition engine need additional space.
3. Grant microphone permission to record, or select an existing audio file in the app. On Android you can also share a voice message from another app with AVA Negar, and with the installed web app where the browser supports it (Chrome and Edge, not Safari or Firefox). After setup, transcription works offline. Negar can normalize Persian spelling conventions, spacing and punctuation. Review individual word suggestions in the editor and use the colloquial-language setting to keep spoken forms, offer written equivalents, or replace recognized colloquial words. A pause of about two seconds starts a new paragraph (not with Whisper); this can be turned off in the settings. Numbers in words can be written in digits (off by default). With “Listen to words” (off by default), tapping a word offers to play what was said; the audio then stays on the device while its text is in the editor. The text can be saved as a text file, Word document or, from a single recording or file, as subtitles (.srt, not with Whisper).

## Tech stack

| Area               | Choice                                                                   |
| ------------------ | ------------------------------------------------------------------------ |
| Language           | TypeScript 6 (`strict`)                                                  |
| UI                 | Angular 22 (standalone, zoneless, signals, `@if`/`@for`, `inject()`)     |
| Styling            | Tailwind CSS 4, RTL, Vazirmatn font bundled from `@fontsource/vazirmatn` |
| Icons              | Lucide outlines from the `lucide` package, bundled (only those used)     |
| Mobile             | Capacitor 9 (Android first, iOS prepared)                                |
| Speech recognition | own plugin `capacitor-offline-asr` with sherpa-onnx 2.0.4 (Android AAR)  |
| Tests / lint       | Vitest (via `ng test`), ESLint flat config, Prettier                     |

## Architecture (hexagonal)

```
src/app/
├─ core/
│  ├─ settings/          AppSettings: text settings (Negar, word suggestions)
│  ├─ domain/            ports, framework-free (enforced by an ESLint rule)
│  │  ├─ audio-file-picker.ts       AudioFilePicker
│  │  ├─ speech-model-manager.ts    SpeechModelManager (choose, download, import, delete models)
│  │  ├─ speech-to-text-engine.ts   SpeechToTextEngine
│  │  ├─ text-normalizer.ts         TextNormalizer, NegarOptions
│  │  ├─ update-checker.ts          UpdateChecker, AvailableUpdate
│  │  └─ word-suggester.ts          WordSuggester, WordSuggestion
│  └─ di/                InjectionTokens + provideAvaNegar({ asr })
├─ infrastructure/
│  ├─ negar/             NegarNormalizerAdapter, NegarWordSuggesterAdapter (on top of @1irani/negar)
│  ├─ asr/               model catalog, engines and model management (native + mock)
│  └─ platform/          copy / share, audio file picker, settings store
├─ features/transcriber/ main screen: store (signals) + component
├─ features/suggestions/ word suggestions: store, mark layer, suggestion bar
├─ features/learning/    learned corrections: store (Negar format), settings panel
├─ features/settings/    settings dialog, model settings: store + panel
└─ shared/              icons (Lucide, bundled) and the tooltip directive
plugins/capacitor-offline-asr/   local Capacitor plugin (TS API, web fallback, Android: recording, download, import, sherpa-onnx)
```

DI tokens: `SPEECH_TO_TEXT_ENGINE`, `SPEECH_MODEL_MANAGER`, `TEXT_NORMALIZER`, `WORD_SUGGESTER`,
`AUDIO_FILE_PICKER`, `UPDATE_CHECKER`.
[`app.config.ts`](src/app/app.config.ts) picks the engine:
`provideAvaNegar({ asr: 'mock' | 'native' | 'auto' })`. The default `auto` uses the native engine on
Android/iOS and the WebAssembly engine in the browser (the simulated one where the browser lacks
OPFS, workers or WebAssembly); `mock` is for tests and UI work.

### Pipeline

```
microphone (16 kHz, mono, PCM16) → SpeechToTextEngine → raw text → NegarNormalizerAdapter
  → word suggestions (likely spellings) → text
```

`NegarNormalizerAdapter` (synchronous, idempotent) applies these steps in order; each one can be
switched off in `NegarOptions`:

1. `fixCharacters`: ي→ی, ك→ک, ة→ه, Arabic-Indic → Persian digits (Negar)
2. `fixSpacing`: double spaces, trimmed lines
3. `fixDigits`: 0–9 → ۰–۹, decimal `٫` and thousands separator `٬` (Negar)
4. `fixHalfSpaces`: می/نمی‌, ‌ها/‌های…, ‌تر/‌ترین, ‌ام/‌ای after silent ه
5. `fixPunctuation`: `, ; ? %` → `، ؛ ؟ ٪` after Persian text, spacing around punctuation
6. ZWNJ cleanup (Negar): removes half-spaces after non-joining letters (`دیوار‌ها` → `دیوارها`)

The orthography comes from Negar's
npm package [`@1irani/negar`](https://github.com/www1saeed/negar/tree/main/packages/core) (MIT, no
dependencies), together with the Virastar rules for half-spaces, punctuation and spacing. The
adapter only decides the order and which steps run.

## Setup

Requirements: Node.js 22+ (tested with 24), npm 11. For Android also JDK 21 and Android Studio with
SDK 37.

```powershell
npm install
npm start            # http://localhost:4200 – fetches the sherpa-onnx web build on first run
```

## Commands

| Command               | Purpose                                       |
| --------------------- | --------------------------------------------- |
| `npm start`           | dev server                                    |
| `npm run build`       | production build into `dist/ava/browser`      |
| `npm test`            | unit tests once (Vitest)                      |
| `npm run test:watch`  | tests in watch mode                           |
| `npm run lint`        | ESLint                                        |
| `npm run format`      | Prettier                                      |
| `npm run cap:sync`    | build + `npx cap sync android`                |
| `npm run android`     | as above, then open Android Studio            |
| `npm run start:site`  | dev server for the website (port 4201)        |
| `npm run build:site`  | prerendered website into `dist/site`          |
| `npm run build:pages` | website + app under `/app/` into `dist/pages` |

Android by hand:

```powershell
npm run build
npx cap sync android
npx cap open android
```

Run `npx cap sync android` after every change to the web code, to Capacitor plugins or to the local
plugin.

## CI and releases

**CI** ([`ci.yml`](.github/workflows/ci.yml)) runs on every pull request (on the merge result with
the target branch), on pushes to `main` and manually (`workflow_dispatch`):

- Web: `npm ci`, lint, Prettier check, tests, build
- Android: `npx cap sync android`, `./gradlew assembleDebug`; the debug APK is kept for 14 days as
  the artifact `ava-negar-debug-apk` of the workflow run

**Release** ([`release.yml`](.github/workflows/release.yml)): a tag `vMAJOR.MINOR.PATCH` (e.g.
`v0.1.0`, pre-release `v0.1.0-rc.1`) builds a signed APK and AAB and attaches them with
`SHA256SUMS.txt` to a GitHub release.

- `versionName` = tag without `v`, `versionCode` = `MAJOR·10000 + MINOR·100 + PATCH`
  (a pre-release and its final version share the same `versionCode`)
- Locally, without a keystore, `assembleRelease` stays unsigned

Create an upload keystore once and store it as repository secrets (Settings → Secrets and variables
→ Actions). Keep the keystore safe: without it you cannot sign updates.

```powershell
keytool -genkeypair -v -keystore ava-negar-upload.jks -keyalg RSA -keysize 4096 -validity 10000 -alias upload
```

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("ava-negar-upload.jks")) | gh secret set ANDROID_KEYSTORE_BASE64
```

```powershell
gh secret set ANDROID_KEYSTORE_PASSWORD
```

```powershell
gh secret set ANDROID_KEY_ALIAS --body upload
```

```powershell
gh secret set ANDROID_KEY_PASSWORD
```

Trigger a release:

```powershell
git tag v0.1.0
```

```powershell
git push origin v0.1.0
```

## Models

Recognition runs with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). The models are defined
in [`asr-models.ts`](src/app/infrastructure/asr/asr-models.ts) (`ASR_MODEL_CATALOG`), each with the
URL, SHA-256 and size of every file. Tap **"مدل‌ها"** (top right) to choose the active model (the
choice is saved), download it, import it offline from a folder, or delete it. The first catalog
entry is the default.

| Preset                                 | Type            | Size    | WER (FLEURS-fa)            | License                  |
| -------------------------------------- | --------------- | ------- | -------------------------- | ------------------------ |
| `FA_SHENAVA_115M_TRANSDUCER` (default) | NeMo transducer | ~152 MB | 12.5 %                     | Apache-2.0               |
| `FA_SHENAVA_KOOCHIK`                   | NeMo CTC        | ~132 MB | 13.2 %                     | **cc-by-nc-4.0** (below) |
| `FA_SHENAVA_RIZEH`                     | NeMo CTC        | ~38 MB  | 17.4 %                     | **cc-by-nc-4.0** (below) |
| `WHISPER_SMALL_FA`                     | Whisper         | ~375 MB | clearly weaker for Persian | MIT                      |

The WER column is measured on all 324 sentences of the Persian FLEURS test split with greedy search
and ZWNJ as a word break; see [the transducer validation](docs/shenava-transducer-validation.md).
Shenava 115M is fine-tuned to write numbers such as years out in words; see
[the numbers fine-tune](docs/shenava-numbers-finetune.md). After an update, a saved choice of the
earlier Shenava 115M export moves to it. Until it is installed, the earlier export keeps recognizing;
its files are deleted once it or another chosen model is installed.
The model cards report lower numbers with their own normalizer. Without a saved choice, the app keeps
a model that is already installed, so an update does not ask for a new download.

**License note:** the sherpa-onnx exports of the Shenava models (`mah92/…` on Hugging Face) are
tagged cc-by-nc-4.0 (non-commercial); the base model `Reza2kn/Shenava-Koochik-v1.0` is apache-2.0.
Clarify this before a commercial release, or switch to Whisper. The settings mark non-commercial
models.

The app source and Negar are MIT-licensed. Downloaded speech models have their own terms. See the [Shenava Koochik](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26), [Shenava Rizeh](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-rizeh-v1.0-non-streaming-int8-2026-06-26), [Shenava 115M transducer](https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer) (Apache-2.0, fine-tuned on FLEURS (CC-BY-4.0) and exported from [Reza2kn/shenava-fa-fastconformer-115m](https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m)), and [Whisper Small export](https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small), based on [OpenAI Whisper under MIT](https://github.com/openai/whisper/blob/main/LICENSE).

### Installing, importing and deleting

- **Download:** one time; interrupted downloads resume, size and SHA-256 are checked.
- **Offline import:** "وارد کردن از پوشه" opens the system folder picker. The folder must contain
  the files with exactly the names from the catalog (e.g. `model.int8.onnx` and `tokens.txt`).
  Every file is checked for size and SHA-256 while it is copied; if a file is missing or a checksum
  does not match, nothing is installed.
- **Delete:** tap twice ("حذف", then "حذف قطعی؟"). While recording or transcribing, the model
  choice is locked.

| What       | Android                                                  | Capacitor view                |
| ---------- | -------------------------------------------------------- | ----------------------------- |
| Models     | `/data/data/org.avanegar.app/files/models/<model-id>/`   | `Directory.Data/models/<id>/` |
| Recordings | `/data/data/org.avanegar.app/cache/recordings/rec-*.wav` | `Directory.Cache/recordings/` |

Model files (`*.onnx`, `*.bin`, `*.gguf`) do not belong in the repository (`.gitignore`).

## Word suggestions

Speech recognizers mishear letters that sound the same (ت/ط, س/ص/ث, ز/ذ/ض/ظ, ه/ح, ق/غ, ا/ع), write
words the dictionary does not know and run words together. The editor corrects what is clear
and offers other spellings for the rest:

- **A safe correction is applied** to each new transcript (موزوع → موضوع). A changed word gets a
  thin underline. Tapping it brings back what the recognizer wrote.
- **Words in doubt stay and get a dotted underline**, for example سد when صد is just as likely. A screen
  reader hears how many there are.
- **Gaps are marked in red.** Where the recognizer could not write a word, the editor shows …
  instead of its `<unk>`. Shenava 115M has no digits in its vocabulary and writes `<unk>` for some
  numbers. A gap counts among the words in doubt; typing over it teaches nothing.
- **Tapping a word** opens the suggestion bar: its variants, numbered, and _Keep_. A variant
  replaces the word the way typing would, so Ctrl+Z undoes it. The bar keeps the focus in the editor
  and the phone keyboard open.
- **Colloquial words** (دیگه, نیومدی) stay as spoken; their written form is offered as a variant.
- With _Auto-edit with Negar_ off, nothing is changed or marked.

The engine is [`@1irani/negar/suggest`](https://github.com/www1saeed/negar/tree/main/packages/core)
behind the `WordSuggester` port. Its word list (about 430 KB) is a separate chunk, loaded when it
is first needed and cached by the service worker. On Android it is part of the app, so it works
offline. The marks live in a layer behind the transparent textarea, with the same font, padding and
wrapping, scrolled along with it. So the editor stays a plain textarea for the keyboard, the
character bar and the system input. Suggestions are recomputed 300 ms after the last edit.

## Punctuation

The speech models write no punctuation. With **Punctuation marks** in the settings (off by default), a
second model adds ، . ؟ to new text: [punct_cap_seg_47_language](https://huggingface.co/1-800-BAD-CODE/punct_cap_seg_47_language)
(Apache-2.0; [int8 version](https://huggingface.co/Younicorn/punct_cap_seg_47_language-ONNX) by Younicorn, 60 MB, downloaded once into the OPFS). It runs with ONNX Runtime as WebAssembly in a
worker, on Android too, and leaves the memory a minute after its last text. The raw text stays without
the marks. A text that has marks already (Whisper) is left alone.

On 1,391 Persian FLEURS sentences, four in a row without their marks, 72 % of the full stops it put were
right and it found 91 % of them; for commas 53 % and 42 %. Many of the wrong full stops
stand where the text has a comma. There are too few questions in it to measure ؟.

## Settings

The gear button in the header opens all settings in one dialog (a native `<dialog>`: full screen on
phones, a panel on wide screens, Esc closes). Changes apply at once and are kept on the device
(Capacitor Preferences); there is nothing to save.

- **Text:** clean up with Negar; word suggestions (needs Negar). Both are remembered now; the Negar
  switch under the editor stays as a shortcut to the same setting.
- **Input:** on desktop the Persian on-screen keyboard and whether the computer keyboard types
  Persian; on touch devices the character bar.
- **Speech model:** the active model and a button to the model management.
- **App:** interface language and the About page.

The text settings live in `AppSettings` (`core/settings`); keyboard, language and model keep their
own stores, and the dialog shows them together.

## Browser add-on

Install it from the store: [Chrome](https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf), [Edge](https://microsoftedge.microsoft.com/addons/detail/eidddpadcelcgigafagghpahojpabnop) or [Firefox](https://addons.mozilla.org/firefox/addon/ava/). Then open its settings (toolbar icon, maybe behind the puzzle piece → **Settings**), download a
speech model once and allow the microphone. Click into a text field, press its microphone button or
**Alt+Shift+A**, speak, and press again.

`projects/extension` is a Manifest V3 add-on for **Chrome/Edge and Firefox**: Persian dictation
into any text field, recognized on the device with the same sherpa-onnx WebAssembly engine and
models as the web app, cleaned up with Negar. Nothing is sent anywhere; the add-on asks for no
host permissions.

- **Start a dictation:** the microphone button at a focused text field, the shortcut
  **Alt+Shift+A**, or the toolbar popup (insert the text into the page or copy it).
- **Settings page:** download, choose and delete the speech model (stored in the add-on's own
  OPFS), allow the microphone, Negar on/off, [punctuation marks](#punctuation) on/off, the field button
  on/off. An added full stop or comma at the end is left out in fields of one line, such as a search.
- **Chrome/Edge:** the background service worker records in an offscreen document (the model
  stays loaded). **Firefox:** no offscreen documents and no microphone in the background page, so
  a small recorder window shows the dictation and closes after it.
- Plain TypeScript bundled with esbuild (no Angular: popup and content script stay small); the
  recognizer, model storage and Negar come from `src/app/infrastructure`.

```powershell
npm run build:extension
```

The build lands in `dist/extension/chrome` and `dist/extension/firefox`. Chrome/Edge:
`chrome://extensions` → Developer mode → _Load unpacked_ → `dist/extension/chrome`. Firefox:
`about:debugging` → This Firefox → _Load Temporary Add-on_ → `dist/extension/firefox/manifest.json`.
`npm run test:extension` type-checks the add-on and runs its tests (part of `npm test`).

## Quick review

_Next uncertain word_ below the editor jumps from one word in doubt to the next (starting again at
the top) and opens its suggestion bar; its counter reads "3 of 7" and is announced to screen readers.

- Keyboard (as in Negar): **Alt+1 … Alt+9** picks a variant, **Alt+↓** / **Alt+↑** go to the next /
  previous word in doubt, **Esc** keeps the word and moves on.
- Touch: swipe sideways across the suggestion bar (left: next word, right: previous) when the bar
  itself does not scroll.

## Colloquial to written

Speech is often colloquial (دیگه, نیومدی, میخوام). The setting _Colloquial words_ decides what new
dictations do with them: _Keep as spoken_, _Offer the written form_ (default: the word is marked and
دیگر is one tap away) or _Write them out_. The button _Written style_ next to the editor converts
the whole text at once, typed words included; each converted word is marked as corrected, so the
spoken form stays one tap away, and the toast offers an undo. The comparison view now shows
everything that changed from the recognizer's text to the editor's (cleanup, corrections,
conversion, edits). Source: the curated table and `colloquial` option of `@1irani/negar/suggest`.

## Learned corrections

When you pick a variant in the suggestion bar, or retype a marked or corrected word, AVA Negar learns
it after a short pause: the same word with the same neighbours (both, then the previous, then the
next word, as in Negar) is corrected in the next dictation and shows "learned" in the bar. _Keep_
on a learned word forgets it.

- Stored only on the device (Capacitor Preferences, key `ava.corrections.v1`); nothing is sent.
- Settings, _Learned corrections_: switch learning off, list the corrections and forget single ones,
  delete all, export and import. The file uses Negar's format (`pinglish-corrections`, version 1),
  so both apps can read each other's exports; a plain `{ "word": "correction" }` object works too.
- `LearnedCorrections` (`features/learning`) passes its lookup to `@1irani/negar/suggest` through
  the `WordSuggester` port.

## Interface language and info page

The interface is available in Persian (default), English and German; the language menu is in the
settings dialog. On the first start the app follows the browser or system language (Persian when none of the
three matches); the choice is then remembered (Capacitor Preferences).

- Texts live in typed dictionaries, `src/app/core/i18n/{fa,en,de}.ts`; `fa.ts` is the reference and
  the `Messages` type makes the compiler reject a missing text. `I18n` switches them at runtime, with
  no reload and no build per language, and sets `lang`, `dir` and the title of the page.
- Numbers use the digits of the language (`Intl.NumberFormat`); model error codes become texts of
  the interface language in `I18n.errorText()`.
- The editor, the keyboard and the character bar stay Persian and right to left in every language.
- _About_ in the header opens the info page: version (from `package.json`), a short explanation,
  links to the website in the interface language, Negar, the source code, the issue tracker and the
  licences.

## Persian input

Correcting a transcript needs Persian letters, the half-space (ZWNJ), Persian digits and punctuation.
`src/app/features/keyboard` gives each device the right tool:

| Where                      | What                                                                          |
| -------------------------- | ----------------------------------------------------------------------------- |
| browser on a desktop       | on-screen keyboard (ISIRI 9147); optionally the physical keyboard as Persian  |
| phone, tablet, Android app | slim bar above the system keyboard: half-space, « » ؟ ، ؛ ـ, digit conversion |

- A coarse pointer (`(pointer: coarse)`) or the native app selects the bar; Gboard and other system
  keyboards already handle Persian letters well, so there is no full keyboard there.
- Keys type through the browser's own editing command (`insertText`), so the cursor, the selection
  and undo behave as with a real keyboard, and the editor keeps the focus (the system keyboard stays
  open). The physical keyboard maps `KeyboardEvent.code`, so it works with any system layout;
  shortcuts with Ctrl, Alt or Meta pass through.
- The switches are remembered (Capacitor Preferences).

## Web app (PWA)

The production build is an installable PWA ([#13](https://github.com/www1saeed/ava-negar/issues/13)):
[`manifest.webmanifest`](public/manifest.webmanifest) (Persian name, RTL, own icons from
`public/icons/*.svg`) and the Angular service worker ([`ngsw-config.json`](ngsw-config.json)). The
service worker caches the app and the Vazirmatn fonts on the first visit, so the app opens without a
network afterwards; it is only active in production builds in the browser, not in `ng serve` and not
in the Android app. [`share-worker.js`](public/share-worker.js) loads it and, before it, takes audio that
other apps share with the installed app (`share_target`): it waits in a cache of its own until it is
converted or declined.

**Speech models in the browser** are stored in the origin private file system (OPFS), see
[`opfs-speech-model-manager.ts`](src/app/infrastructure/asr/opfs-speech-model-manager.ts). The
models dialog downloads them once from Hugging Face or imports them offline from a folder (folder
picker; file selection where the browser has none). Every file is checked against its SHA-256 while
it streams in (with [`@noble/hashes`](https://github.com/paulmillr/noble-hashes), so large files
never sit in memory as a whole); a model only counts as installed once all files are verified, and a
failed attempt leaves nothing behind. The app asks the browser to keep the storage persistent.

**Speech recognition in the browser** runs sherpa-onnx compiled to WebAssembly in a Web Worker
([`public/asr/sherpa-worker.js`](public/asr/sherpa-worker.js)), with the same models and results as
on Android and nothing leaving the device. The worker copies the active model from OPFS into the
engine, builds the recognizer and frees the copy again. Recordings (MediaRecorder) and audio files
are decoded and resampled to 16 kHz mono by the browser; long audio is cut into pieces of at most
28 s where a sentence most likely ends – the longest clear pause in the last 12 s before each
limit, else the quietest spot – so words are rarely split (limit 1 hour; Android 6 hours). Measured with Shenava Rizeh on a desktop: the model loads in about 3 s, and 14.5 s of
audio are recognized in about 1.2 s on one thread.

The engine files (`sherpa-onnx-wasm-web.wasm` 16.5 MB, its JS glue and `sherpa-onnx-asr.js`) come
from k2-fsa's official generic web build `sherpa_onnx_web` 2.0.4 (Apache-2.0, no model inside).
[`scripts/fetch-sherpa-wasm.mjs`](scripts/fetch-sherpa-wasm.mjs) downloads the archive once,
checks it and every file against pinned SHA-256 values and puts them into the git-ignored
`public/sherpa-onnx/`; `npm start` and `npm run build` run it automatically (`npm run fetch:sherpa`
fetches again). The service worker prefetches the engine, so recognition also works offline. The
Android app leaves these files out of its assets and keeps using the native engine.

Test locally (service workers need `localhost` or https):

```powershell
npm run build
python -m http.server 4300 --bind 127.0.0.1 --directory dist/ava/browser
```

## Website (GitHub Pages)

After changing the PNG source icons in `public/icons/`, install Pillow 13.0.0 and run
`python scripts/generate-site-images.py` from the repository root to regenerate the checked-in website images.

The website at https://ava.1irani.com is a second Angular application in this workspace,
`projects/site`. It is prerendered into static HTML: Persian at `/`, English at `/en/`, German at
`/de/`, each with the pages guide, how it works, download and about. It shares the brand colours and
the font with the app (`src/brand.css`); all texts live in `projects/site/src/app/content/` (one file
per language, the type makes sure no language misses a field).

- `npm run build:pages` builds the website, builds the app with base href `/app/` (configuration
  `pages`) and puts both together in `dist/pages`, with `CNAME`, `.nojekyll` and a `404.html`.
- The workflow `.github/workflows/pages.yml` runs this on every push to `main` and deploys to GitHub
  Pages. Under _Settings → Pages_ the source must be _GitHub Actions_; the custom domain is
  `ava.1irani.com` (DNS: CNAME to `www1saeed.github.io`), with _Enforce HTTPS_.
- The app's service worker only covers `/app/`, so it never caches the website pages.
- The [website cache policy](docs/website-cache-policy.md) records the current HTTP caching decision and live header checks.
- The website loads nothing from other servers either and has no analytics.

## Draft

The editor text is kept on the device and comes back after a reload or when the system ended the app,
with the raw text and the open gaps. It is saved at most every half second and when the app goes to
the background. Emptying the editor removes it. The web app uses `localStorage` (a new
tab gets the last change; a reload keeps what its own tab showed, through `sessionStorage`). The Android app uses `files/drafts/`, which its backup rules leave out of
system backups and device transfers.

## Offline guarantee

- The recognizer processes audio locally. The app bundles its fonts and engine files, and
  uses the network for web app delivery, model downloads, and update checks. Transcription
  does not send audio or text to those services. Sharing or inserting text can disclose it
  to the destination selected by the user.
- `index.html` sets a Content Security Policy with `default-src 'self'`; `connect-src` allows only
  the app itself, `blob:` (picked audio files) and Hugging Face (`huggingface.co` and its download
  hosts) for the model download, and `api.github.com` for the update check; `worker-src 'self'` for the speech worker. A server that sends its
  own CSP header must also allow `'wasm-unsafe-eval'` in `script-src`, or the engine cannot start.
- Network use: the one-time model download (native plugin or browser, https only), which the offline
  import replaces completely, and the optional update check (below). Neither is needed to work.

## Update check

When the app opens (and when the web app comes back to the front), it looks for a newer version, if
_Check for updates_ is on in the settings (default). Offline or on any error it finds nothing and
the app starts as usual; the check never delays the start.

- **Web app:** Angular's service worker (`SwUpdate`) asks the app's own site. A downloaded version
  shows the notice _Reload_; the editor text is carried over the reload (`sessionStorage`). A broken
  cache (`unrecoverable`) gets its own notice.
- **Android app:** at most once a day one request to
  `api.github.com/repos/www1saeed/ava-negar/releases/latest`. A newer tag shows _Download_, which
  opens the release page; nothing is downloaded or installed by the app. No data is sent; GitHub sees
  the IP address. The About page and the settings say so.
- **Google Play build** (`npm run build:play`, the AAB of a release): no check, no setting and no
  link to the APK, because apps from Google Play may only be updated by Google Play. The switch is
  `IS_PLAY_BUILD` ([`distribution.ts`](src/app/core/distribution.ts)).
- Port `UpdateChecker` (token `UPDATE_CHECKER`) with `PwaUpdateChecker` and `GithubReleaseChecker`
  (`infrastructure/update`); `UpdateStore` (`features/update`) shows the notice.

## Plugin `capacitor-offline-asr`

API: [`definitions.ts`](plugins/capacitor-offline-asr/src/definitions.ts):
`getModelInfo`, `downloadModel` (+ event `downloadProgress`), `importModel` (folder path or folder
picker), `deleteModel`, `loadModel`, `startRecording`, `stopRecording`, `transcribe`,
`cancelTranscription`, `pickAudioFile`, `takeSharedAudio`, microphone permission. A model is passed as `AsrModelSpec` (type `nemo_ctc` or
`whisper` and its files).

Android (`plugins/capacitor-offline-asr/android/src/main/java/org/avanegar/offlineasr/`):

| File                  | Job                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `OfflineAsrPlugin.kt` | Capacitor methods, file and folder pickers; inference on its own thread                      |
| `RecordingService.kt` | Keeps the microphone in the background (foreground service), notification with a stop button |
| `Pcm16Recorder.kt`    | recording with `AudioRecord`, 16 kHz mono PCM16, as WAV                                      |
| `AudioDecoder.kt`     | all formats (WAV too) through MediaCodec → 16 kHz mono, streamed, max. 6 h; ADPCM WAV too    |
| `ModelDownloader.kt`  | download with resume (HTTP Range), SHA-256 check                                             |
| `ModelImporter.kt`    | offline import from a folder (SAF tree URI or path), size and SHA-256 checked on copy        |
| `SherpaEngine.kt`     | loads/caches `OfflineRecognizer`; decodes the stream in pieces up to 28 s (one in memory)    |
| `LevelRaiser.kt`      | raises the level of quiet audio before recognition                                           |
| `PauseSplitter.kt`    | finds where to cut long audio: at a pause, else at the quietest spot                         |
| `ModelSpec.kt`        | validates the model description (safe file names, https only)                                |

sherpa-onnx comes as an AAR from JitPack (`com.github.k2-fsa.sherpa-onnx:sherpa-onnx:v2.0.4`; the
version can be overridden with `sherpaOnnxVersion` in `android/variables.gradle`). The app packages
only the ABIs `arm64-v8a`, `armeabi-v7a` and `x86_64`.

Audio files: "فایل" opens a file picker (Android: system dialog, `content://` URI, no storage
permission needed). Anything MediaCodec decodes is supported, plus ADPCM WAV, up to 6 hours.

Known limits: long audio is decoded in pieces of at most 28 s. Both engines cut at the longest clear
pause near the limit, else at the quietest spot; without any pause a word can still be split. In the
browser the file picker returns a `blob:` URL that the WebAssembly engine reads directly.

## License

MIT. Text normalization comes from [`@1irani/negar`](https://github.com/www1saeed/negar) (MIT).
