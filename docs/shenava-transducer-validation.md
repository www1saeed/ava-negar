# Shenava 115M transducer validation

This evaluates the alternative from [issue #74](https://github.com/www1saeed/ava-negar/issues/74#issuecomment-7874505120). The source is the [Shenava 115M Phase B v4 checkpoint](https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m), published under Apache-2.0. The comparison uses the [Persian FLEURS test split](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data/fa_ir).

## Results

The local export passed ONNX validation and produced 136,481,470 bytes of model and vocabulary files. A second export from the same checkpoint reproduced that total. Native sherpa-onnx decoded the first recording of all 324 distinct sentences in the test split: 5,092 seconds of audio with 8,192 reference words. Both recognizers used greedy search and four CPU threads.

| Recognizer               | Word errors |    WER |   CER | Model load |   Decode |
| ------------------------ | ----------: | -----: | ----: | ---------: | -------: |
| Current Koochik CTC int8 |       1,080 | 13.18% | 5.67% |     1.84 s | 173.53 s |
| Shenava 115M RNNT int8   |       1,028 | 12.55% | 4.73% |     1.35 s | 170.22 s |
| Shenava Rizeh CTC int8   |       1,422 | 17.36% | 7.44% |     2.30 s | 104.99 s |

A paired bootstrap over sentences (10,000 rounds) gives 95% intervals for the transducer minus the CTC model. The WER difference lies between −1.48 and +0.20 percentage points and the CER difference between −1.30 and −0.61 points. The transducer makes fewer character errors at the same speed. Its lower word error rate is not significant on this sample.

An earlier 24-sentence pilot reported 28.47% and 30.38% WER. Its normalization deleted ZWNJ, so a reference "می‌خواهم" became one word while both recognizers write "می خواهم" as two. Neither recognizer emits ZWNJ, and the comparison now treats it as a word break. The same 24 sentences then give 15.07% and 16.05% WER, with a 95% difference interval of −1.87 to +3.50 points. That sample was too small to separate the models.

The Rizeh row comes from a separate run of the same command with `--ctc` pointing at the Rizeh files. Its timings come from that run and are not paired with the other two rows. The app's model settings show these three WER values, rounded to one decimal.

## App integration

The app now uses a fine-tune of this checkpoint that writes numbers out in words; see [the numbers fine-tune](shenava-numbers-finetune.md). This section describes the first export.

The export is published at [1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8](https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8). Its files match the manifest. `FA_SHENAVA_115M_TRANSDUCER` in `asr-models.ts` pins every file to one commit of that repository with its SHA-256 and size. The web worker and the Android engine load it as a `nemo_transducer` with greedy search.

In the browser, the app downloaded and verified the model through the model settings. Its worker, with one WebAssembly thread, then decoded the 32.4-second recording of FLEURS sentence 1735 in 5.0 seconds after a 1.9-second model load.

The private recording reported in the issue showed the same direction with a larger gap: 26.8% WER for Koochik CTC and 23.7% for the transducer. The transducer is the default model. A measurement on a physical ARM64 phone remains open.

## Hotwords

The model settings take a list of special terms, one per line. Only the transducer uses it, because hotwords need the model's own SentencePiece vocabulary (`bpe.vocab`, 14,919 bytes, pinned like the other files). The app keeps only Persian letters, writes ي/ك as ی/ک, removes vowel marks and turns ZWNJ into a space, since the model never writes ZWNJ. With a non-empty list, the worker and the Android engine build the recognizer with `modified_beam_search`, 4 active paths, `modelingUnit: 'bpe'` and a score of 4 per token. An empty list keeps greedy search. A changed list rebuilds the recognizer on the next use.

A second switch, off by default, also favours the words of the learned corrections: the corrected form of each one learned in AVA (entries imported from Negar map Pinglish and are left out), after the user's own list and within the same cap of 200. A hotword applies everywhere, so a correction learned for one context counts only once the same correction is learned in a second place. Use and then recency decide which words fit under the cap; they are passed in a fixed order, so learning a word again rebuilds nothing. At start the app waits for the corrections before it warms up the model. With the switch on, every recognition uses beam search as soon as one such word exists. In the browser, four corrections whose original words do not occur in FLEURS sentence 1735 made the app write all four corrected words (پرینستون، زاد و ولد، کاکتوسی، سهره). The recognition took 24.3 s instead of 1.2 s with the switch off.

`bpe.vocab` is optional. A model installed before the file existed stays installed. A missing or damaged copy turns off only the hotwords. When hotwords are saved and the file is missing, recognition starts at once with greedy search, and the app fetches and verifies the file in the background (30-second deadline in the browser; the native HTTP timeouts on Android). The next recognition after it arrives rebuilds the recognizer with hotwords. A failed write leaves no file behind, so the next attempt can repair it. A folder import without the file also succeeds. On Android the hotwords file exists only while the recognizer is built.

In the browser, FLEURS sentence 1735 (32.4 s, one WebAssembly thread) gave these results:

| List                                           | Decode time | Listed terms recognized |
| ---------------------------------------------- | ----------: | ----------------------: |
| Empty (greedy search)                          |       4.8 s |                     1/5 |
| پرینستون، اوپسالا، کاکتوسی، سهره، زاد و ولد    |      28.4 s |                     4/5 |
| Same list through the app (split at pauses)    |      27.5 s |                     5/5 |
| Three terms that do not occur in the recording |      30.0 s |                       — |

Without hotwords the model wrote پیرینستون، ابسالا، کاک توسی، چهره and لذت و بلد. With unrelated terms it wrote the same text as greedy search and inserted none of them. Beam search was about six times slower here, and the pane ran in the background, which may slow it further. With 1 or 2 active paths decoding took about 9 s, but whole words were dropped, so the app keeps 4. The settings text warns that recognition gets several times slower.

On the Android emulator described below, the CI debug APK of this change gave the following results through the `OfflineAsr` plugin, with two threads and the same recording:

- **Without `bpe.vocab`:** the model reported as available. A request with hotwords decoded with greedy search and did not fail.
- **Fetching the file:** `downloadModel` then fetched only `bpe.vocab` in 1.5 s.
- **Greedy search:** 2.0 to 3.5 s. Errors: پیرینستون، لذت و بلد and کاک توسی (twice).
- **With the five terms:** 10.1 to 10.2 s, in two runs. All four errors were corrected, and اوپسالا, which greedy search already got right, stayed right.
- **Three unrelated terms:** 10.2 s, the same text as greedy search.
- **Changing the list:** rebuilding the recognizer took about 1.4 s.

## Android emulator

The measurement used the CI debug APK of this branch on an Android 15 x86_64 emulator (AOSP image, four cores, about 2.9 GiB of guest RAM, WHPX on an AMD Ryzen AI 9 HX PRO 370). Both models were copied into the app's model directory. The test drove the app's own `OfflineAsr` plugin through the WebView DevTools socket, with two threads as in the app. Each run started after force-stopping the app, with no model warmed up. ADB sampled `dumpsys meminfo` about once a second for the main app process, where the recognizer runs.

The 3- and 10-minute fixtures join the first public FLEURS test recordings with 250 ms of silence and cut them to length. They are 16 kHz mono PCM16 WAV files of 5,760,044 and 19,200,044 bytes. Each combination ran three times in alternating order. The table gives medians. Every run of a combination returned the same number of characters.

| Model             | Audio  | Model load | Recognition |  Peak PSS |  Peak RSS | Characters |
| ----------------- | ------ | ---------: | ----------: | --------: | --------: | ---------: |
| Koochik CTC       | 3 min  |     1.89 s |      9.54 s | 624.8 MiB | 782.9 MiB |      1,449 |
| Shenava 115M RNNT | 3 min  |     1.53 s |      9.83 s | 608.5 MiB | 766.5 MiB |      1,439 |
| Koochik CTC       | 10 min |     1.84 s |     29.99 s | 704.3 MiB | 863.0 MiB |      4,552 |
| Shenava 115M RNNT | 10 min |     1.72 s |     31.87 s | 685.2 MiB | 842.8 MiB |      4,483 |

The transducer loads faster and peaks about 16 to 19 MiB lower. It takes 3% longer for 3 minutes and 6% longer for 10 minutes. Both recognize about 19 times faster than real time. PSS was about 97 MiB before loading and about 280 to 290 MiB after loading for both models. Five seconds after recognition it stayed within 1% of the peak. The emulator runs x86_64 code on a desktop processor. Speed on an ARM64 phone will differ, and the comparison between the two models is the main result.

## Reproduce the export and comparison

Use an isolated Python environment. The verified run used Python 3.13, NeMo 3.1.0, CPU PyTorch and TorchAudio 2.9.1, ONNX 1.24.0, ONNX Runtime 1.32.0, and sherpa-onnx 2.0.4. The exporter follows the [sherpa-onnx 2.0.4 NeMo export](https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.4/scripts/nemo/fast-conformer-hybrid-transducer-ctc/export-onnx-transducer-non-streaming.py) with local checkpoint loading and file verification.

```sh
python -m pip install torch==2.9.1+cpu torchaudio==2.9.1+cpu --index-url https://download.pytorch.org/whl/cpu
python -m pip install 'nemo-toolkit[asr]==3.1.0' onnx==1.24.0 onnxruntime==1.32.0 sherpa-onnx==2.0.4
```

1. Download `shenava_fa_115m_phaseB_v4.nemo` from the linked model repository. The exporter validates the published SHA-256 before restoring it.
2. Obtain the Koochik CTC files specified as `FA_SHENAVA_KOOCHIK` in `asr-models.ts`. Put `model.int8.onnx` and `tokens.txt` in the same local directory. For the Rizeh row, put the `FA_SHENAVA_RIZEH` files in a second directory. Its `model.int8.onnx` has SHA-256 `6bdd4ab80626ddfe0b19338a5c96fcc4f2021ad78899cece20a805a48dc5250d`, and its `tokens.txt` matches Koochik's.
3. Download `test.tsv` and `audio/test.tar.gz` from the pinned FLEURS directory above. The comparison reads the original audio archive directly.

```sh
python scripts/export-shenava-transducer.py \
  dist/asr-inputs/shenava_fa_115m_phaseB_v4.nemo dist/asr-inputs/shenava-rnnt-int8
python scripts/benchmark-shenava-transducer.py \
  --references dist/asr-inputs/test.tsv --audio dist/asr-inputs/test.tar.gz \
  --ctc dist/asr-inputs/koochik --transducer dist/asr-inputs/shenava-rnnt-int8 \
  --threads 4
python scripts/benchmark-shenava-transducer.py \
  --references dist/asr-inputs/test.tsv --audio dist/asr-inputs/test.tar.gz \
  --ctc dist/asr-inputs/rizeh --transducer dist/asr-inputs/shenava-rnnt-int8 \
  --threads 4
```

The export writes the three INT8 ONNX graphs, recognition tokens, SentencePiece vocabulary, and a manifest of byte sizes and SHA-256 hashes. The JSON output names the CTC directory as `ctc_model` and reports the `ctc` and `transducer` results. The comparison takes the first recording for each distinct sentence ID in the pinned TSV; `--limit N` keeps the first N IDs. Both recognizers receive the same 16 kHz mono samples and use greedy decoding with four CPU threads. It compares normalized raw hypotheses with the references and reports corpus-level WER and CER with paired bootstrap intervals for their differences. Normalization treats ZWNJ as a word break. Character error rate excludes spaces. Timed decoding starts with prepared audio and model loading is reported separately.
