"""Run a paired desktop pilot for Ava's 44.1/48 kHz resampling paths."""

import argparse
import hashlib
import io
import json
import runpy
import time
from pathlib import Path

import numpy as np
import sherpa_onnx
import soundfile
import soxr

benchmark = runpy.run_path(str(Path(__file__).with_name("benchmark-shenava-transducer.py")))
TARGET_RATE = 16000


def linear(samples, rate, android):
    """Mirror interpolation and end-of-stream handling of the two app resamplers."""
    step = rate / TARGET_RATE
    if android:
        positions = np.concatenate(([0.0], np.cumsum(np.full(len(samples) - 1, step))))
        positions = positions[positions < len(samples) - 1]
    else:
        positions = np.arange((len(samples) - 1) * TARGET_RATE // rate + 1) * step
    left = positions.astype(np.intp)
    fraction = positions - left
    if android:
        fraction = fraction.astype(np.float32)
    else:
        # JavaScript performs interpolation in double precision before storing a float32.
        samples = samples.astype(np.float64)
    right = np.minimum(left + 1, len(samples) - 1)
    return (samples[left] + (samples[right] - samples[left]) * fraction).astype(np.float32)


def fixture(samples, rate, codec):
    upsampled = soxr.resample(samples, TARGET_RATE, rate, quality="HQ")
    wav = io.BytesIO()
    soundfile.write(wav, upsampled, rate, format="WAV", subtype=codec)
    wav.seek(0)
    decoded, actual_rate = soundfile.read(wav, dtype="float32")
    if actual_rate != rate:
        raise ValueError(f"Expected {rate} Hz, got {actual_rate}")
    return decoded


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--references", type=Path, required=True)
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--limit", type=int, default=24)
    args = parser.parse_args()
    clips = benchmark["read_sample"](args.references, args.audio, args.limit)
    model_files = {
        role: benchmark["part"](args.model, role) if role != "tokens" else args.model / "tokens.txt"
        for role in ("encoder", "decoder", "joiner", "tokens")
    }
    recognizer = sherpa_onnx.OfflineRecognizer.from_transducer(
        **{role: str(path) for role, path in model_files.items()},
        model_type="nemo_transducer",
        decoding_method="greedy_search",
        sample_rate=TARGET_RATE,
        feature_dim=80,
        num_threads=4,
    )

    def evaluate(prepared, convert):
        elapsed = 0.0
        resample_seconds = 0.0
        errors = []
        for reference, samples in prepared:
            start = time.perf_counter()
            waveform = convert(samples)
            resample_seconds += time.perf_counter() - start
            stream = recognizer.create_stream()
            stream.accept_waveform(TARGET_RATE, waveform)
            recognizer.decode_stream(stream)
            elapsed += time.perf_counter() - start
            guess = benchmark["normalize"](stream.result.text)
            words = reference.split()
            chars = reference.replace(" ", "")
            errors.append((
                benchmark["distance"](words, guess.split()), len(words),
                benchmark["distance"](chars, guess.replace(" ", "")), len(chars),
            ))
        word_errors, words, char_errors, chars = map(sum, zip(*errors))
        return {
            "wer": word_errors / words, "cer": char_errors / chars,
            "processing_seconds": round(elapsed, 4), "resample_seconds": round(resample_seconds, 4),
        }, errors

    rows = []
    for rate in (44100, 48000):
        for codec in ("PCM_16", "IMA_ADPCM"):
            prepared = [(ref, fixture(samples, rate, codec)) for _, ref, samples in clips]
            baseline, before = evaluate(prepared, lambda samples: linear(samples, rate, codec == "PCM_16"))
            reference, after = evaluate(prepared, lambda samples: soxr.resample(samples, rate, TARGET_RATE, quality="HQ"))
            rows.append({
                "rate": rate, "codec": codec, "linear": baseline, "soxr_hq": reference,
                "wer_difference_95ci": benchmark["paired_bootstrap"](before, after, 0),
                "cer_difference_95ci": benchmark["paired_bootstrap"](before, after, 2),
            })

    def digest(path):
        with path.open("rb") as file:
            return hashlib.file_digest(file, "sha256").hexdigest()

    print(json.dumps({
        "sentence_ids": [identifier for identifier, _, _ in clips],
        "audio_seconds": sum(len(samples) for _, _, samples in clips) / TARGET_RATE,
        "model_sha256": {role: digest(path) for role, path in model_files.items()},
        "results": rows,
    }, indent=2))


if __name__ == "__main__":
    main()
