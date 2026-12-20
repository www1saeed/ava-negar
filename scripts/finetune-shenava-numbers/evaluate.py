"""Compare .nemo checkpoints on the FLEURS fa test split (held out): WER and numbers written.

usage: evaluate.py TSV TAR TOKENS NEMO...   (greedy RNNT decoding in NeMo, fp32, CPU)

WER is reported against the FLEURS reference as written (digits) and against the same reference
with its numbers written out as the fine-tuning taught (sentences prepare.py would keep). A year
counts as written when its words appear in the hypothesis.
"""
import csv
import io
import json
import re
import sys
import tarfile
import tempfile
import unicodedata
from pathlib import Path

import nemo.collections.asr as nemo_asr
import soundfile
import torch
from num2words import num2words

sys.path.insert(0, str(Path(__file__).parent))
from prepare import load_vocabulary, spoken  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
torch.set_num_threads(24)
tsv, tar, tokens, *models = map(Path, sys.argv[1:])
load_vocabulary(tokens)
DIGIT = re.compile(r"[0-9۰-۹]")
YEAR = re.compile(r"(?<![0-9])(1[5-9]\d\d|20\d\d)(?![0-9])")


def normalize(text):
    text = unicodedata.normalize("NFKC", text).translate(str.maketrans("يك", "یک"))
    text = "".join(
        " " if c in "\u200c\u200d" or unicodedata.category(c).startswith(("P", "S")) else c
        for c in text.casefold()
        if not unicodedata.category(c).startswith("M")
    )
    return " ".join(text.split())


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nxt = [i]
        for j, y in enumerate(b, 1):
            nxt.append(min(row[j] + 1, nxt[-1] + 1, row[j - 1] + (x != y)))
        row = nxt
    return row[-1]


rows, seen = {}, set()
for r in csv.reader(open(tsv, encoding="utf-8-sig", newline=""), delimiter="\t", quoting=csv.QUOTE_NONE):
    if r[0] not in seen:
        seen.add(r[0])
        rows[r[1]] = (r[0], r[2], r[3])
work = Path(tempfile.mkdtemp())
paths = {}
with tarfile.open(tar, "r|gz") as archive:
    for member in archive:
        name = Path(member.name).name
        if member.isfile() and name in rows:
            audio, rate = soundfile.read(io.BytesIO(archive.extractfile(member).read()), dtype="float32")
            paths[name] = work / name
            soundfile.write(paths[name], audio, rate)
names = list(rows)

for path in models:
    model = nemo_asr.models.ASRModel.restore_from(str(path), map_location="cpu")
    model.eval()
    model.change_decoding_strategy(decoder_type="rnnt")
    out = model.transcribe([str(paths[n]) for n in names], batch_size=8, verbose=False)
    hyps = [h.text if hasattr(h, "text") else h for h in (out[0] if isinstance(out, tuple) else out)]
    errors = words = spelled_errors = spelled_words = 0
    years = years_written = 0
    per = {}
    for name, hyp in zip(names, hyps):
        ident, raw, ref = rows[name]
        hyp_norm = normalize(hyp)
        ref_words, hyp_words = normalize(ref).split(), hyp_norm.split()
        errors += distance(ref_words, hyp_words)
        words += len(ref_words)
        said = spoken(raw)
        if said:
            spelled_errors += distance(said.split(), hyp_words)
            spelled_words += len(said.split())
        per[ident] = hyp
        for year in YEAR.findall(unicodedata.normalize("NFKC", raw)):
            years += 1
            years_written += f" {num2words(int(year), lang='fa')} " in f" {hyp_norm} "
    print(f"{path.name}: WER {errors / words:.2%} (digits)  {spelled_errors / spelled_words:.2%} "
          f"(spelled, {spelled_words} words)  years written {years_written}/{years}", flush=True)
    (path.with_suffix(".test.json")).write_text(json.dumps(per, ensure_ascii=False, indent=1), encoding="utf-8")
