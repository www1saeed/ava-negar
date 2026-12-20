# Shenava 115M numbers fine-tune

The vocabulary of Shenava 115M has Persian letters only: no digits, no punctuation. The published
checkpoint drops most numbers it cannot spell out. On the Persian FLEURS test split, the int8 export
wrote none of the 22 years (`۱۹۴۰`) and left no trace for 20 of them. Shenava Koochik writes every year
out in words (`هزار و نهصد و چهل`). This fine-tune teaches the 115M model the same habit without
changing its vocabulary. The app's default model since this change is the fine-tuned export,
[1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer](https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer).

## Data

- Persian FLEURS train and dev splits at the revision pinned in
  [the transducer validation](shenava-transducer-validation.md) (CC-BY-4.0).
- `prepare.py` writes the numbers out with `num2words`: whole numbers, also with thousands
  separators, ordinals (`۱۶م` → `شانزدهم`) and percent (`درصد`). It leaves out any recording with
  another digit form (times, decimals, ranges, scores, numbers in parentheses) or a character outside
  the model's vocabulary. Every converted number was reviewed by hand in `train-review.tsv`.
- Training mix: all 425 train clips up to 20 seconds with a number (1.9 h) and as many clips without
  one, 850 clips or 3.0 hours. Validation: the 357 kept dev clips. The test split stays held out.

## Training

`train.py` starts from `shenava_fa_115m_phaseB_v4.nemo` with the original Phase B optimizer: AdamW,
learning rate 3e-5 with warmup and cosine decay over 3 epochs, batch 8, clips up to 20 seconds. On
a 24-thread CPU without CUDA one epoch took about 80 minutes. The released checkpoint is the one after
epoch 2; epoch 3 was no better.

| Checkpoint | Dev WER (RNNT) | Test WER, numbers in words | Test years written (of 22) |
| ---------- | -------------: | -------------------------: | -------------------------: |
| Base       |              – |                     11.21% |                          0 |
| Epoch 1    |          8.92% |                     10.92% |                          2 |
| Epoch 2    |          8.49% |                     10.41% |                          5 |
| Epoch 3    |              – |                     10.45% |                          5 |

These are float32 NeMo results from `evaluate.py`. The dev WER of the base model and of epoch 3 was not
recorded.

## Export

int8 in the decoder and joiner cut years apart (`هزار و چهل` for 1940). The export therefore
quantizes only the encoder (`--float-heads`). Decoder and joiner stay float32, which adds 16 MB to
the download. Native sherpa-onnx 2.0.4, greedy search, four threads, all 324 test sentences:

| Bundle                             |   Size | WER, numbers in words | WER, sentences without numbers | Years exact |
| ---------------------------------- | -----: | --------------------: | -----------------------------: | ----------: |
| Base export, all int8              | 137 MB |                11.59% |                         11.25% |        0/22 |
| Fine-tune, all int8                | 137 MB |                10.66% |                         10.91% |        2/22 |
| Fine-tune, int8 per channel        | 137 MB |                10.54% |                         10.82% |        3/22 |
| Fine-tune, int8 encoder (released) | 152 MB |                10.30% |                         10.56% |        4/22 |
| Fine-tune, all float32             | 477 MB |                10.33% |                         10.49% |        5/22 |

Against the reference as written, with digits, `benchmark-shenava-transducer.py` gives 12.52% WER
and 5.08% CER for the released bundle, against 12.55% and 4.73% for the base export. A year written
out counts there as several wrong words where a dropped year counts as one, so that reference
penalizes the fine-tune. The app keeps reporting this measure, rounded to 12.5%.

About half of the years are still missing or partial. Training and test sentences come from the
same source, read Wikipedia, so part of the gain on sentences without numbers may not carry over.
On a long private recording the fine-tune wrote the year ۱۳۵۸ and a clock time that the base export
had dropped, and the rest of the text changed little in either direction.

## Reproduce

Use the environment from [the transducer validation](shenava-transducer-validation.md) and
`num2words`. Run Python with `-X utf8` on Windows: NeMo reads manifests in the system encoding.
Download `train.tsv`, `dev.tsv`, `audio/train.tar.gz` and `audio/dev.tar.gz` from the pinned FLEURS
directory into one folder.

```sh
python scripts/finetune-shenava-numbers/prepare.py dist/fleurs dist/shenava-rnnt-int8/tokens.txt dist/numbers
python scripts/finetune-shenava-numbers/train.py dist/asr-inputs/shenava_fa_115m_phaseB_v4.nemo \
  dist/numbers/train-mix.jsonl dist/numbers/dev-all.jsonl dist/numbers/run --epochs 3 --lr 3e-5
python scripts/finetune-shenava-numbers/evaluate.py dist/asr-inputs/test.tsv dist/asr-inputs/test.tar.gz \
  dist/shenava-rnnt-int8/tokens.txt dist/asr-inputs/shenava_fa_115m_phaseB_v4.nemo dist/numbers/run/epoch-*.nemo
python scripts/export-shenava-transducer.py --fine-tuned --float-heads \
  dist/numbers/run/epoch-2.nemo dist/shenava-numbers
python scripts/benchmark-shenava-transducer.py --references dist/asr-inputs/test.tsv \
  --audio dist/asr-inputs/test.tar.gz --ctc dist/asr-inputs/koochik --transducer dist/shenava-numbers
```

Training is seeded, but CPU threads make it not bit-for-bit repeatable. The export's
`manifest.json` records the SHA-256 of the fine-tuned checkpoint and of the base checkpoint.
