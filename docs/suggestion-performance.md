# Word suggestion performance

The marking options and typed corrections shipped in [#67](https://github.com/www1saeed/ava-negar/pull/67). These measurements use the built-in benchmark from [#72](https://github.com/www1saeed/ava-negar/pull/72) for [issue #66](https://github.com/www1saeed/ava-negar/issues/66). The synthetic input contained 756 words, equivalent to approximately five minutes of speech.

## Setup

- **PWA build:** AVA Negar 0.1.0, local production Pages output, Chromium 161 on Windows x64, 393 × 873 viewport and 4× page CPU throttling. Each of three runs used a fresh browser context. The throttling setting applies to the page target. Worker timings retain the behavior of the browser and host scheduler.
- **Android app:** AVA Negar 0.1.0 debug APK from [CI run 50546406342](https://github.com/www1saeed/ava-negar/actions/runs/50546406342), Android 15 x86_64 emulator, four guest cores, about 2.9 GiB guest RAM, and WebView 124.0.6367.219. The benchmark ran on the initial document and after two reloads in the same Android app process. The emulator had no active default network.

Each run tested the two marking levels with a web worker and on the main thread. The first check includes initialization. Later check times below are medians of the three run medians, with five later checks in each run and level. The benchmark measures suggestion processing after text is available. It excludes speech recognition and the editor's debounce.

The app uses the web worker when available and falls back to the main thread if the worker is unavailable or fails. The main-thread rows show that fallback. In the worker path, the first check runs asynchronously while the editor accepts input. The first marks appear when the result is ready.

| Environment      | Engine      | First check, median (range) | Later checks, few | Later checks, unknown |
| ---------------- | ----------- | --------------------------: | ----------------: | --------------------: |
| PWA build        | Web worker  |   4,146 ms (4,124–4,198 ms) |             15 ms |                 14 ms |
| PWA build        | Main thread |   2,158 ms (2,094–2,167 ms) |             57 ms |                 50 ms |
| Android emulator | Web worker  |     4,849 ms (821–4,946 ms) |             32 ms |                 24 ms |
| Android emulator | Main thread |     1,359 ms (495–8,103 ms) |             18 ms |                 11 ms |

Both platforms marked four words with **Only words in doubt** and 16 with **Every word not in the dictionary**. The longest observed page timer gap across runs ranged from 86 to 142 ms with the PWA worker and from 2,164 to 2,259 ms on the PWA main thread. In the emulator the ranges were 26–35 ms and 409–8,038 ms respectively. Looking up candidates for four words through the worker took 19–26 ms in the PWA and 16–79 ms in the emulator. The Android first-check spread limits what can be inferred about real phones.

## Regression coverage

Chromium, Firefox and WebKit verified marking after restoring an unedited transcript, switching to the less strict level, typing a replacement for a known unmarked word, and restoring the learned correction and setting after reload. The existing synthetic fixture is supplemented by seven isolated dictionary-unknown examples from a [published recording analysis](https://github.com/www1saeed/negar/issues/70). The eighth published token, `منهات`, is still classified as known by Negar 0.3.0, so strict marking leaves it unmarked. This remains a dictionary or morphology case.

The performance check on a physical mid-range Android phone remains open.
