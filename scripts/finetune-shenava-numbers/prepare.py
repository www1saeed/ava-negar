"""Build NeMo manifests from FLEURS fa with digits written out as Persian words.

Only unambiguous numbers are converted: whole numbers (also with thousands separators), an
ordinal suffix ام/م and a percent sign. An utterance with any other digit form (times, decimals,
ranges, codes, numbers in parentheses, which speakers often skip) is left out, as is one with a
character outside the model's vocabulary.

usage: prepare.py FLEURS_DIR TOKENS_TXT OUT_DIR
"""
import csv
import io
import json
import random
import re
import sys
import tarfile
import unicodedata
from collections import Counter
from pathlib import Path

import soundfile
from num2words import num2words


def load_vocabulary(tokens: Path) -> None:
    """The letters the model writes: a transcript with any other is left out."""
    global ALLOWED
    vocab = set()
    for line in tokens.read_text(encoding="utf-8").splitlines():
        piece = line.rsplit(" ", 1)[0]
        if not piece.startswith("<"):
            vocab.update(piece.replace("▁", ""))
    ALLOWED = vocab | {" "}


ALLOWED: set[str] = set()

# Separators: ASCII and Arabic comma, and the Arabic thousands (U+066C) and decimal (U+066B) signs.
# A decimal point after the digits keeps the number unconverted, so its utterance is left out.
NUMBER = re.compile(r"(?<![\w.,،٫٬/:–-])(\d{1,3}(?:[,،٬]\d{3})+|\d+)(\u200c?ام|م)?(%|٪)?(?![\w/:–-]|[.,،٫٬]\d)")
DIGIT = re.compile(r"\d")


def ordinal(words: str) -> str:
    *head, last = words.split(" ")
    if last == "سه":
        last = "سوم"
    elif last.endswith("ی"):
        last += " ام"
    else:
        last += "م"
    return " ".join([*head, last])


def spoken(raw: str) -> str | None:
    """The transcript as the model should write it, or None if it is left out."""
    text = unicodedata.normalize("NFKC", raw)
    # Letters the model does not write, as it writes them (تأسیس -> تاسیس, امضاء -> امضا).
    text = text.translate(str.maketrans("يكۀةأإ۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "یکههاا" + "0123456789" * 2, "ء"))
    # Numbers in parentheses (often skipped) and scores or ranges (26 - 0: read in several ways).
    if re.search(r"\([^)]*\d|\d\s*[-–]\s*\d", text):
        return None

    def say(m: re.Match) -> str:
        value = int(re.sub(r"[,،٬]", "", m.group(1)))
        words = num2words(value, lang="fa")
        if m.group(2):
            words = ordinal(words)
        if m.group(3):
            words += " درصد"
        return f" {words} "

    text = NUMBER.sub(say, text)
    if DIGIT.search(text):
        return None
    text = text.replace("\u200c", " ").replace("\u200d", "")
    text = "".join(
        " " if unicodedata.category(c).startswith(("P", "S", "Z")) else c
        for c in text
        if not unicodedata.category(c).startswith(("M", "C"))
    )
    text = " ".join(text.split())
    if not text or set(text) - ALLOWED:
        return None
    return text


def rows(fleurs: Path, split: str):
    with open(fleurs / f"{split}.tsv", encoding="utf-8-sig", newline="") as f:
        yield from csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE)


def main() -> None:
    fleurs, tokens, out = map(Path, sys.argv[1:4])
    out.mkdir(parents=True, exist_ok=True)
    sys.stdout.reconfigure(encoding="utf-8")
    load_vocabulary(tokens)
    stats = Counter()
    for split in ("train", "dev"):
        keep = {}
        review = []
        for r in rows(fleurs, split):
            has_digits = bool(DIGIT.search(unicodedata.normalize("NFKC", r[2]).translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))))
            text = spoken(r[2])
            stats[(split, "digits" if has_digits else "plain", "kept" if text else "dropped")] += 1
            if text:
                keep[r[1]] = (text, has_digits)
                if has_digits:
                    review.append((r[0], r[2], text))
        audio_dir = out / "audio" / split
        audio_dir.mkdir(parents=True, exist_ok=True)
        lines = []
        with tarfile.open(fleurs / f"{split}.tar.gz", "r|gz") as archive:
            for member in archive:
                name = Path(member.name).name
                if not (member.isfile() and name in keep):
                    continue
                audio, rate = soundfile.read(io.BytesIO(archive.extractfile(member).read()), dtype="float32")
                if rate != 16000 or audio.ndim != 1:
                    continue
                path = audio_dir / name
                soundfile.write(path, audio, rate)
                text, has_digits = keep[name]
                lines.append({"audio_filepath": str(path), "duration": round(len(audio) / rate, 3),
                              "text": text, "numbers": has_digits})
        (out / f"{split}-all.jsonl").write_text(
            "\n".join(json.dumps(l, ensure_ascii=False) for l in lines) + "\n", encoding="utf-8")
        seen = set()
        with open(out / f"{split}-review.tsv", "w", encoding="utf-8") as f:
            for ident, raw, text in review:
                if ident not in seen:
                    seen.add(ident)
                    f.write(f"{ident}\t{raw}\t{text}\n")
        numbers = [l for l in lines if l["numbers"]]
        print(f"{split}: {len(lines)} clips ({sum(l['duration'] for l in lines) / 3600:.2f} h), "
              f"{len(numbers)} with numbers ({sum(l['duration'] for l in numbers) / 3600:.2f} h)")

    # Training mix: every clip with numbers and as many plain clips, so the rest is not forgotten.
    train = [json.loads(l) for l in (out / "train-all.jsonl").read_text(encoding="utf-8").splitlines()]
    numbers = [l for l in train if l["numbers"] and l["duration"] <= 20]
    plain = [l for l in train if not l["numbers"] and l["duration"] <= 20]
    random.Random(74).shuffle(plain)
    mix = numbers + plain[: len(numbers)]
    random.Random(74).shuffle(mix)
    (out / "train-mix.jsonl").write_text(
        "\n".join(json.dumps(l, ensure_ascii=False) for l in mix) + "\n", encoding="utf-8")
    print(f"mix: {len(mix)} clips ({sum(l['duration'] for l in mix) / 3600:.2f} h)")
    print(dict(stats))


if __name__ == "__main__":
    main()
