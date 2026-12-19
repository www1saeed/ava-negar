# Ava Negar performance baseline

Measured on December 19, 2026 for [issue #54](https://github.com/www1saeed/ava-negar/issues/54). The Pages build was produced from `f5f3767` with `npm run build:pages`. The website measurements used the deployed site. The PWA measurements used a local copy of that production build.

## Website

Chrome for Testing 161.0.8219.4 and web-vitals 5.1.0 measured each public home page three times per profile in a new browser context with the browser cache disabled. Mobile used a 393 × 873 viewport, 4× CPU slowdown, 150 ms added latency, and 1.6 Mbit/s down and 0.75 Mbit/s up. Desktop used a 1366 × 768 viewport without throttling. INP covers four taps or clicks on the first FAQ disclosure per run.

| Profile | URL    | Median LCP, range (ms) | Median CLS | Median INP, range (ms) |
| ------- | ------ | ---------------------: | ---------: | ---------------------: |
| Mobile  | `/`    |        840 (624–2,052) |     0.0142 |            88 (88–120) |
| Mobile  | `/de/` |          768 (688–804) |     0.0010 |             64 (56–72) |
| Mobile  | `/en/` |          732 (704–744) |     0.0013 |             72 (72–72) |
| Desktop | `/`    |          432 (228–596) |     0.0019 |             24 (24–24) |
| Desktop | `/de/` |          264 (244–264) |     0.0011 |             24 (24–24) |
| Desktop | `/en/` |          244 (228–388) |     0.0015 |             24 (24–24) |

Lighthouse 12.8.2, one run per preset on `/`, provides a separate navigation-only comparison. The mobile preset used simulated slow 4G and 4× CPU slowdown. Lighthouse TBT describes main-thread blocking during navigation.

| Preset  | Performance |    FCP |    LCP |    CLS |    TBT |
| ------- | ----------: | -----: | -----: | -----: | -----: |
| Mobile  |          69 | 4.19 s | 4.79 s | 0.0015 | 217 ms |
| Desktop |          99 | 0.74 s | 0.90 s | 0.0023 |   3 ms |

The mobile Lighthouse run exceeded the 2.5 s LCP threshold, consistent with the direction of the earlier Lighthouse result in [issue #61](https://github.com/www1saeed/ava-negar/issues/61). The scripted run uses a different throttling and sampling method. Field percentiles remain unverified because the public PageSpeed Insights API returned a quota error. Field Core Web Vitals are evaluated at the 75th percentile. [Web Vitals methodology](https://web.dev/articles/vitals)

| Initial production asset | Raw bytes | Locally gzipped bytes |
| ------------------------ | --------: | --------------------: |
| Site main JavaScript     |   450,466 |               128,432 |
| Site CSS                 |    43,020 |                 8,253 |
| PWA main JavaScript      |   350,502 |               111,915 |
| PWA CSS                  |    46,809 |                 8,752 |

Compressed sizes are calculated from the local build files. The scripted browser runs requested and received both site assets uncompressed. Production serves gzip when requested with `Accept-Encoding: gzip, br`. The uncompressed transfers affect the scripted timing under the mobile bandwidth limit.

## PWA model and offline cache

The test ran the local Pages build in a persistent Chromium profile. The model was Shenava Koochik, with 131,899,020 bytes of verified model and token data in origin-private storage. The measurement starts when the app posts a load request to the recognition worker and ends when the worker replies that the model is loaded. It includes engine initialization and local model reads as needed.

- The first online load after installation took **2,232 ms**.
- In three fresh browser processes with the origin stopped and network access disabled, cold worker loads took **1,975, 1,922, and 2,181 ms**. Navigation-to-model-ready times were **2,326, 2,264, and 2,536 ms**.
- The service worker served the app and 16 HTTP resources from cache per offline run. The same-origin update manifest request failed offline, as expected. Each run transcribed the same 14.5-second Persian WAV and returned 126 characters. File selection through visible text took **2,348, 2,817, and 2,597 ms**, including interaction and decoding.
- The manifest contains **23 prefetched files totaling 18,442,784 raw bytes**, including 16,710,005 bytes for the engine group. Two optional assets are lazy-loaded. Model data is separate from the service-worker cache.
- A controlled local model download was cut off after the server sent **4 MiB** of a response that advertised the complete file size. The app showed a retry action and removed the partial model directory. The second download transferred the complete files, passed the normal installation checks, and loaded the model. The observed recovery is specific to the local fixture.

## Android long-audio memory

The Android 15 x86_64 emulator had about 2.91 GiB of guest RAM and ran the signed Ava Negar v0.1.0 release with the default Shenava Koochik model. Both imports ran with airplane mode enabled and no active default network. Each run started after force-stopping the app. The pre-import sample was taken 2.5 seconds after the model-ready banner appeared.

Both fixtures use the same [public Persian speech sample](https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26/blob/main/test_wavs/0.wav), repeated with 250 ms of silence between repetitions and cut to the target length. They are 16 kHz, mono, PCM16 WAV files.

ADB sampled `dumpsys meminfo org.avanegar.app` approximately once a second during file selection and transcription. PSS apportions shared pages, while RSS counts each resident page mapped by that process. The table reports sampled peaks for the main app process, where the native recognizer runs. Separate WebView and system processes are outside these totals. Elapsed time includes opening the file in the picker and observing the transcript through the UI.

| Audio length | Input bytes | Elapsed | Samples | Transcript characters | Pre-import PSS |  Peak PSS |  Peak RSS | PSS after completion |
| ------------ | ----------: | ------: | ------: | --------------------: | -------------: | --------: | --------: | -------------------: |
| 3 min        |   5,760,044 |  31.6 s |      24 |                 1,520 |      261.8 MiB | 502.1 MiB | 656.3 MiB |            488.3 MiB |
| 10 min       |  19,200,044 |  79.9 s |      61 |                 5,056 |      260.2 MiB | 670.4 MiB | 825.1 MiB |            658.8 MiB |

PSS after completion was sampled after a five-second wait. Peak native-heap PSS was 417.4 MiB and 585.3 MiB respectively. The 10-minute run used 168.3 MiB more peak PSS than the three-minute run in this setup. Five seconds after completion, PSS remained at 97% and 98% of the sampled peaks for the three- and ten-minute runs, respectively. These samples establish how much process memory remained resident at that point. On a physical ARM64 phone, use the same model and fixtures to track whether PSS returns to its pre-import level after a longer idle period and whether a second import in the same process raises the baseline.
