# Shenava 115M transducer validation

This evaluates the alternative from [issue #74](https://github.com/www1saeed/ava-negar/issues/74#issuecomment-7874505120). The source is the [Shenava 115M Phase B v4 checkpoint](https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m), published under Apache-2.0. The comparison uses the [Persian FLEURS test split](https://huggingface.co/datasets/google/fleurs/tree/70bb2e84b976b7e960aa89f1c648e09c59f894dd/data/fa_ir).

## Results

The local export passed ONNX validation and produced 136,481,470 bytes of model and vocabulary files. Native sherpa-onnx decoded 402.06 seconds of public audio with 576 reference words. Both recognizers used greedy search and four CPU threads.

| Recognizer               | Word errors |    WER |   CER | Model load |  Decode |
| ------------------------ | ----------: | -----: | ----: | ---------: | ------: |
| Current Koochik CTC int8 |         164 | 28.47% | 6.03% |     2.12 s | 15.96 s |
| Shenava 115M RNNT int8   |         175 | 30.38% | 5.70% |     1.55 s | 16.06 s |

A browser smoke test also used the repository's shipped sherpa-onnx 2.0.4 WebAssembly engine with the exported transducer configuration. One 28-second excerpt from FLEURS sentence 1735 produced Persian text. This exercised the engine directly, ahead of any app worker or Android integration.

The 24-clip comparison measures the greedy recognizers on public FLEURS audio. The private recording reported in the issue remains a separate result. The public sample favors the current CTC model on word errors and the transducer on character errors. Keep Koochik as the default. A broader paired quality check, hotword evaluation, Android integration, and artifact publication remain open.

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
  --limit 24 --threads 4
```

The export writes the three INT8 ONNX graphs, recognition tokens, SentencePiece vocabulary, and a manifest of byte sizes and SHA-256 hashes. The comparison takes the first recording for each of the first 24 distinct sentence IDs in the pinned TSV. Both recognizers receive the same 16 kHz mono samples and use greedy decoding with four CPU threads. It compares normalized raw hypotheses with the references and reports corpus-level WER and CER. Character error rate excludes spaces. Timed decoding starts with prepared audio and model loading is reported separately.
