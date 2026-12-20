# Resampling benchmark

[Issue #89](https://github.com/www1saeed/ava-negar/issues/89) compares Ava's linear downsampling with a band-limited reference at 44.1 and 48 kHz.

## Desktop pilot

The pilot takes the first recording for each of 24 distinct Persian FLEURS test sentences (402.06 seconds). The originals are 16 kHz. It upsamples them with SoXR HQ and round-trips them through mono PCM16 or IMA ADPCM WAV with libsndfile. For each file, both resamplers receive the same decoded samples. The PCM16 baseline mirrors the Android linear arithmetic and the IMA ADPCM baseline mirrors the web linear arithmetic. The pilot uses Python implementations of that arithmetic and desktop sherpa-onnx. It does not exercise Android MediaCodec, the browser's ADPCM decoder, or the end-to-end import path.

All variants use the catalogue's Shenava 115M Numbers transducer with greedy search and four threads. The script runs an unmeasured warm-up decode and alternates the order of the variants across clips. It prints the model hashes, sentence IDs, corpus WER and CER, and paired bootstrap intervals. Timed processing covers resampling and recognition. It excludes WAV decoding, model load, and text post-processing. These desktop timings compare the pilot implementations and do not estimate phone or browser latency.

To reproduce with the same FLEURS archives described in [the Shenava validation](shenava-transducer-validation.md), install NumPy, SoundFile, SoXR, and sherpa-onnx 2.0.4 in a Python environment and supply the Numbers model bundle pinned in the app catalogue.

```sh
python scripts/benchmark-resampling.py --references fa-test.tsv --audio fa-test.tar.gz \
  --model shenava-numbers --limit 24
```

| Input              | WER linear / SoXR | CER linear / SoXR | Processing linear / SoXR |
| ------------------ | ----------------: | ----------------: | -----------------------: |
| 44.1 kHz PCM16     |   13.94% / 13.94% |     5.34% / 5.42% |          7.64 s / 7.59 s |
| 44.1 kHz IMA ADPCM |   13.94% / 14.10% |     5.50% / 5.38% |          7.64 s / 7.61 s |
| 48 kHz PCM16       |   14.10% / 13.78% |     5.54% / 5.38% |          7.68 s / 7.54 s |
| 48 kHz IMA ADPCM   |   14.10% / 13.78% |     5.54% / 5.46% |          7.59 s / 7.53 s |

Every paired 95% interval includes zero for both WER and CER. The pilot also checked a synthetic 11 kHz tone: at both input rates the linear paths retained aliased energy after downsampling, while SoXR reduced the output RMS below 0.001 after trimming 100 output samples at each edge. That verifies the expected filter behavior independently of the speech accuracy result.

## Import measurements with source-rate Persian speech

- **44.1 kHz:** 12 [ManaTTS](https://huggingface.co/datasets/MahtaFetrat/Mana-TTS) clips (49.48 seconds, 134 reference words) selected from the first 16 dataset rows using high alignment quality and continuous matches. The published waveforms are 44.1 kHz and were used at their distributed rate. The [paper](https://aclanthology.org/2025.naacl-long.464/) describes MP3 source material and vocal isolation, so this group does not establish an unprocessed 44.1 kHz recording chain.
- **44.1 kHz HamBam:** 4 [HamBam v3.0](https://doi.org/10.48564/unibafd-v80bg-h0243) conversational excerpts (67.51 seconds, 115 reference words) from `oh_f_amirali`, `oh_f_grandpa`, `oh_m_football`, and `oh_m_television`. The source WAV headers report 44.1 kHz stereo.
- **48 kHz HamBam:** 4 conversational excerpts (60.33 seconds, 143 reference words) from `oh_m_corona3`, `oh_f_father`, `oh_f_mask`, and `oh_f_pool`. The source WAV headers report 48 kHz stereo.

The HamBam channels were averaged at each file's source rate, with no sample-rate conversion before preparing the matched variants. The references were transcribed into Persian script from the spoken-form ELAN annotations, keeping colloquial forms. They received no independent second transcription. The archive verifies the distributed WAV rates; original recorder settings are unavailable.

The ManaTTS file IDs in test order were `302-27`, `125-41`, `131-48`, `280-7`, `241-53`, `241-58`, `241-70`, `461-81`, `182-7`, `182-94`, `182-120`, and `105-15`. For HamBam, cut from the start time of the first alignable ELAN annotation to the end time of the last one. IDs are local to the corresponding EAF file.

| HamBam excerpt in test order | First annotation | Last annotation |
| ---------------------------- | ---------------- | --------------- |
| `oh_m_corona3`               | `a1`             | `a7`            |
| `oh_f_father`                | `a1`             | `a7`            |
| `oh_f_mask`                  | `a1`             | `a40`           |
| `oh_f_pool`                  | `a2`             | `a8`            |
| `oh_f_amirali`               | `a2`             | `a3`            |
| `oh_f_grandpa`               | `a1`             | `a74`           |
| `oh_m_football`              | `a1`             | `a4`            |
| `oh_m_television`            | `a55`            | `a7`            |

The Android 15 x86_64 emulator ran Ava's native `OfflineAsr.transcribe` method in the debug APK from `ea03b84`. This calls the production file decoder and recognition engine; the harness provided a local file path directly to the plugin, bypassing the document chooser. The browser test drove **Convert audio file** in the production Chromium build and supplied IMA ADPCM WAV through the browser file chooser. It used the real ADPCM decoder, linear resampler, and WASM recognizer, with Negar cleanup and suggestions disabled. Each platform used the same Shenava 115M Numbers bundle for both variants with greedy search and no hotwords.

For comparison, SoXR HQ processed the same source-rate samples offline. For the browser, its input came from Ava's own ADPCM decoder applied to the same compressed WAV. The 16 kHz result was written to PCM16 WAV and imported through the same app entry point. Thus the reference bypasses high-rate linear downsampling while keeping the downstream recognizer. Variants alternated order across clips. Timings are summed per-clip import and recognition times for one measured run per variant. Android used the native elapsed time from the plugin. Chromium measured from submitting the selected file to visible text. The reference timing excludes offline SoXR, and its browser route decodes PCM rather than ADPCM, so neither timing difference predicts a production speedup.

| Import path            |     Source group | WER linear / SoXR | CER linear / SoXR | Import time linear / SoXR |
| ---------------------- | ---------------: | ----------------: | ----------------: | ------------------------: |
| Android PCM WAV        | ManaTTS 44.1 kHz |     5.22% / 5.22% |     1.22% / 1.22% |         2.157 s / 1.844 s |
| Android PCM WAV        |  HamBam 44.1 kHz |   24.35% / 25.22% |     6.01% / 5.77% |         1.729 s / 1.565 s |
| Android PCM WAV        |    HamBam 48 kHz |   13.29% / 13.29% |     1.90% / 1.90% |         1.795 s / 1.438 s |
| Chromium IMA ADPCM WAV | ManaTTS 44.1 kHz |     5.22% / 4.48% |     1.22% / 1.01% |         3.996 s / 3.476 s |
| Chromium IMA ADPCM WAV |  HamBam 44.1 kHz |   25.22% / 23.48% |     5.77% / 5.53% |         4.461 s / 3.697 s |
| Chromium IMA ADPCM WAV |    HamBam 48 kHz |   13.29% / 13.29% |     1.90% / 1.90% |         3.384 s / 3.445 s |

At 44.1 kHz, SoXR changed the word-error count by −1 on Chromium with ManaTTS and −2 on Chromium with HamBam. In the corresponding Android groups it changed by 0 and +1. Both 48 kHz groups had identical WER and CER. All paired 95% intervals include zero for both metrics. This sample provides no consistent accuracy benefit that warrants replacing the current resampler. A larger sample with high-frequency background sound, source recordings with a documented capture chain, and repeated on-device measurements would address the remaining uncertainty.
