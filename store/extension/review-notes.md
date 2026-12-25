# Reviewer and dashboard answers (English, for all three stores)

## Single purpose (Chrome Web Store)

Dictate Persian speech into text fields on web pages, with speech recognition running locally in the add-on (no server).

## Permission justifications (Chrome Web Store / Edge)

- **storage:** Saves the user's settings (Negar cleanup on/off, punctuation on/off, field button on/off, chosen speech model) and the current dictation state, locally.
- **offscreen:** The service worker cannot use the microphone or WebAssembly workers. An offscreen document (reason USER_MEDIA, WORKERS) records the microphone and runs the speech recognizer while a dictation is running.
- **Content script on all URLs (`<all_urls>`):** Shows the microphone button next to the focused text field and inserts the recognized text at the cursor. It works on whatever site the user types on, so it cannot be limited to a list of sites. To decide whether a space is needed before the inserted text and whether an added punctuation mark fits after it, the script reads the focused field's text and selection around the cursor, locally. It does not store or transmit that content or any other page content; it only writes the recognized text into the field the user is typing in.
- **Remote code:** No. All code, including the WebAssembly speech recognizer (sherpa-onnx) and ONNX Runtime Web for the punctuation model, is in the package. `'wasm-unsafe-eval'` in the CSP is needed to instantiate these WebAssembly modules. Downloaded model files are data, not code.

## Data usage (Chrome Web Store "Privacy practices")

- Collected data: none. Tick no data categories.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used for creditworthiness or lending.
- Privacy policy URL: https://ava.1irani.com/en/privacy/
- Network: speech-model files are downloaded from huggingface.co only when the user clicks "Download" on the options page, and the punctuation model (60 MB) only when the user ticks "Add punctuation marks" there. The add-on does not upload audio or transcripts for recognition. The destination website can read or transmit the text inserted into its field.

## Notes for the reviewer (all stores)

To test: open the options page, download "Shenava Rizeh" (38 MB, the smallest model), allow the microphone, then click into any text field, press the microphone button (or Alt+Shift+A), speak Persian and press it again. Without a model, starting a dictation opens the options page with the model list. New in 0.3.0: "Add punctuation marks" on the options page (optional, downloads 60 MB).

## addons.mozilla.org: source code and build

The package is bundled and minified with esbuild, so the source must be uploaded too: use `ava-negar-source-<version>.zip` from the GitHub release (a `git archive` of the tagged commit).

Build instructions (Node.js 24, npm 11; Linux, macOS or Windows):

```
npm ci
npm run build:extension
```

The Firefox package is then in `dist/extension/firefox/`. `npm run build:extension` first runs `scripts/fetch-sherpa-wasm.mjs`, which downloads the unmodified sherpa-onnx WebAssembly build (sherpa_onnx_web 2.0.4 from https://pub.dev/api/archives/sherpa_onnx_web-2.0.4.tar.gz) and checks every file against a pinned SHA-256 checksum. Those files (`sherpa-onnx/`) are third-party library code (Apache-2.0) and are not modified. `onnxruntime/ort-wasm-simd-threaded.wasm` is the unmodified file from the npm package onnxruntime-web (MIT).
