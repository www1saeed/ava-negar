"""Compare the two int8 Shenava recognizers on a fixed Persian FLEURS sample."""

import argparse
import csv
import io
import json
import tarfile
import time
import unicodedata
from pathlib import Path

import sherpa_onnx
import soundfile


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKC", text).translate(str.maketrans("يك", "یک"))
    text = "".join(
        " " if unicodedata.category(char).startswith(("P", "S")) else char
        for char in text.casefold()
        if not unicodedata.category(char).startswith("M") and char not in "\u200c\u200d"
    )
    return " ".join(text.split())


def distance(expected, actual) -> int:
    row = list(range(len(actual) + 1))
    for i, left in enumerate(expected, 1):
        next_row = [i]
        for j, right in enumerate(actual, 1):
            next_row.append(min(row[j] + 1, next_row[-1] + 1, row[j - 1] + (left != right)))
        row = next_row
    return row[-1]


def read_sample(references: Path, audio: Path, limit: int):
    rows = {}
    seen = set()
    with references.open(encoding="utf-8-sig", newline="") as file:
        for identifier, filename, _, transcript, *_ in csv.reader(
            file, delimiter="\t", quoting=csv.QUOTE_NONE
        ):
            if identifier in seen:
                continue
            seen.add(identifier)
            rows[filename] = (identifier, normalize(transcript))
            if len(rows) == limit:
                break
    if limit < 1 or len(rows) != limit:
        raise ValueError(f"Expected {limit} distinct FLEURS sentence IDs, found {len(rows)}")

    clips = {}
    with tarfile.open(audio, "r|gz") as archive:
        for member in archive:
            name = Path(member.name).name
            if member.isfile() and name in rows:
                with archive.extractfile(member) as file:
                    samples, rate = soundfile.read(io.BytesIO(file.read()), dtype="float32")
                if rate != 16000 or samples.ndim != 1 or not len(samples):
                    raise ValueError(f"{name} must be a nonempty 16 kHz mono recording")
                clips[name] = samples
                if len(clips) == limit:
                    break
    if missing := rows.keys() - clips.keys():
        raise ValueError(f"FLEURS archive is missing {sorted(missing)}")
    return [(identifier, transcript, clips[name]) for name, (identifier, transcript) in rows.items()]


def measure(factory, clips):
    start = time.perf_counter()
    recognizer = factory()
    startup = time.perf_counter() - start
    word_errors = char_errors = words = chars = 0
    seconds = 0.0
    for _, reference, audio in clips:
        start = time.perf_counter()
        stream = recognizer.create_stream()
        stream.accept_waveform(16000, audio)
        recognizer.decode_stream(stream)
        hypothesis = stream.result.text
        seconds += time.perf_counter() - start

        guess = normalize(hypothesis)
        reference_words = reference.split()
        reference_chars = reference.replace(" ", "")
        word_errors += distance(reference_words, guess.split())
        char_errors += distance(reference_chars, guess.replace(" ", ""))
        words += len(reference_words)
        chars += len(reference_chars)
    return {
        "word_errors": word_errors,
        "reference_words": words,
        "wer": word_errors / words,
        "char_errors": char_errors,
        "reference_chars": chars,
        "cer": char_errors / chars,
        "model_load_seconds": round(startup, 3),
        "decode_seconds": round(seconds, 3),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--references", type=Path, required=True)
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--ctc", type=Path, required=True)
    parser.add_argument("--transducer", type=Path, required=True)
    parser.add_argument("--limit", type=int, default=24)
    parser.add_argument("--threads", type=int, default=4)
    args = parser.parse_args()

    clips = read_sample(args.references, args.audio, args.limit)
    recognizer = sherpa_onnx.OfflineRecognizer
    common = {"num_threads": args.threads, "sample_rate": 16000, "feature_dim": 80}
    ctc = measure(
        lambda: recognizer.from_nemo_ctc(
            model=str(args.ctc / "model.int8.onnx"), tokens=str(args.ctc / "tokens.txt"), **common
        ),
        clips,
    )
    transducer = measure(
        lambda: recognizer.from_transducer(
            encoder=str(args.transducer / "encoder.int8.onnx"),
            decoder=str(args.transducer / "decoder.int8.onnx"),
            joiner=str(args.transducer / "joiner.int8.onnx"),
            tokens=str(args.transducer / "tokens.txt"),
            model_type="nemo_transducer",
            **common,
        ),
        clips,
    )
    result = {
        "sentence_ids": [identifier for identifier, _, _ in clips],
        "audio_seconds": sum(len(samples) for _, _, samples in clips) / 16000,
        "threads": args.threads,
        "koochik_ctc": ctc,
        "shenava_115m_rnnt": transducer,
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
