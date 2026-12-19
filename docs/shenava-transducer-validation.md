# Shenava 115M transducer validation

This evaluates the alternative from [issue #74](https://github.com/www1saeed/ava-negar/issues/74#issuecomment-7874505120). The source is the [Shenava 115M Phase B v4 checkpoint](https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m), published under Apache-2.0. The comparison uses the [Persian FLEURS test split](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data/fa_ir).

## Results

The local export passed ONNX validation and produced 136,481,470 bytes of model and vocabulary files. A second export from the same checkpoint reproduced that total. Native sherpa-onnx decoded the first recording of all 324 distinct sentences in the test split: 5,092 seconds of audio with 8,192 reference words. Both recognizers used greedy search and four CPU threads.

| Recognizer               | Word errors |    WER |   CER | Model load |   Decode |
| ------------------------ | ----------: | -----: | ----: | ---------: | -------: |
| Current Koochik CTC int8 |       1,080 | 13.18% | 5.67% |     1.84 s | 173.53 s |
| Shenava 115M RNNT int8   |       1,028 | 12.55% | 4.73% |     1.35 s | 170.22 s |

A paired bootstrap over sentences (10,000 rounds) gives 95% intervals for the transducer minus the CTC model. The WER difference lies between −1.48 and +0.20 percentage points and the CER difference between −1.30 and −0.61 points. The transducer makes fewer character errors at the same speed. Its lower word error rate is not significant on this sample.

An earlier 24-sentence pilot reported 28.47% and 30.38% WER. Its normalization deleted ZWNJ, so a reference "می‌خواهم" became one word while both recognizers write "می خواهم" as two. Neither recognizer emits ZWNJ, and the comparison now treats it as a word break. The same 24 sentences then give 15.07% and 16.05% WER, with a 95% difference interval of −1.87 to +3.50 points. That sample was too small to separate the models.

## App integration

The export is published at [1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8](https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8). Its files match the manifest. `FA_SHENAVA_115M_TRANSDUCER` in `asr-models.ts` pins every file to one commit of that repository with its SHA-256 and size. The web worker and the Android engine load it as a `nemo_transducer` with greedy search.

In the browser, the app downloaded and verified the model through the model settings. Its worker, with one WebAssembly thread, then decoded the 32.4-second recording of FLEURS sentence 1735 in 5.0 seconds after a 1.9-second model load. Android compiles in CI but is not yet measured on a device.

The private recording reported in the issue showed the same direction with a larger gap: 26.8% WER for Koochik CTC and 23.7% for the transducer. The transducer is the default model. Hotwords and a device measurement remain open.

## Reproduce the export and comparison

Use an isolated Python environment. The verified run used Python 3.13, NeMo 3.1.0, CPU PyTorch and TorchAudio 2.9.1, ONNX 1.24.0, ONNX Runtime 1.32.0, and sherpa-onnx 2.0.4. The exporter follows the [sherpa-onnx 2.0.4 NeMo export](https://github.com/k2-fsa/sherpa-onnx/blob/v2.0.4/scripts/nemo/fast-conformer-hybrid-transducer-ctc/export-onnx-transducer-non-streaming.py) with local checkpoint loading and file verification.

```sh
python -m pip install torch==2.9.1+cpu torchaudio==2.9.1+cpu --index-url https://download.pytorch.org/whl/cpu
python -m pip install 'nemo-toolkit[asr]==3.1.0' onnx==1.24.0 onnxruntime==1.32.0 sherpa-onnx==2.0.4
```

1. Download `shenava_fa_115m_phaseB_v4.nemo` from the linked model repository. The exporter validates the published SHA-256 before restoring it.
2. Obtain the current Koochik CTC files specified in `asr-models.ts`. Put `model.int8.onnx` and `tokens.txt` in the same local directory.
3. Download `test.tsv` and `audio/test.tar.gz` from the pinned FLEURS directory above. The comparison reads the original audio archive directly.

```sh
python scripts/export-shenava-transducer.py \
  dist/asr-inputs/shenava_fa_115m_phaseB_v4.nemo dist/asr-inputs/shenava-rnnt-int8
python scripts/benchmark-shenava-transducer.py \
  --references dist/asr-inputs/test.tsv --audio dist/asr-inputs/test.tar.gz \
  --ctc dist/asr-inputs/koochik --transducer dist/asr-inputs/shenava-rnnt-int8 \
  --threads 4
```

The export writes the three INT8 ONNX graphs, recognition tokens, SentencePiece vocabulary, and a manifest of byte sizes and SHA-256 hashes. The comparison takes the first recording for each distinct sentence ID in the pinned TSV; `--limit N` keeps the first N IDs. Both recognizers receive the same 16 kHz mono samples and use greedy decoding with four CPU threads. It compares normalized raw hypotheses with the references and reports corpus-level WER and CER with paired bootstrap intervals for their differences. Normalization treats ZWNJ as a word break. Character error rate excludes spaces. Timed decoding starts with prepared audio and model loading is reported separately.
