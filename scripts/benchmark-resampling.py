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

    def decode(waveform):
        stream = recognizer.create_stream()
        stream.accept_waveform(TARGET_RATE, waveform)
        recognizer.decode_stream(stream)
        return stream.result.text

    def evaluate_clip(reference, samples, convert):
        start = time.perf_counter()
        waveform = convert(samples)
        resample_seconds = time.perf_counter() - start
        hypothesis = decode(waveform)
        elapsed = time.perf_counter() - start
        guess = benchmark["normalize"](hypothesis)
        words = reference.split()
        chars = reference.replace(" ", "")
        errors = (
            benchmark["distance"](words, guess.split()), len(words),
            benchmark["distance"](chars, guess.replace(" ", "")), len(chars),
        )
        return elapsed, resample_seconds, errors

    def summarize(measurements):
        elapsed, resample_seconds, errors = zip(*measurements)
        word_errors, words, char_errors, chars = map(sum, zip(*errors))
        return {
            "wer": word_errors / words, "cer": char_errors / chars,
            "processing_seconds": round(sum(elapsed), 4),
            "resample_seconds": round(sum(resample_seconds), 4),
        }, errors

    decode(clips[0][2])
    rows = []
    for rate in (44100, 48000):
        for codec in ("PCM_16", "IMA_ADPCM"):
            prepared = [(ref, fixture(samples, rate, codec)) for _, ref, samples in clips]
            converters = {
                "linear": lambda samples: linear(samples, rate, codec == "PCM_16"),
                "soxr_hq": lambda samples: soxr.resample(samples, rate, TARGET_RATE, quality="HQ"),
            }
            measurements = {name: [] for name in converters}
            for index, (ref, samples) in enumerate(prepared):
                order = converters if index % 2 == 0 else reversed(converters)
                for name in order:
                    measurements[name].append(evaluate_clip(ref, samples, converters[name]))
            baseline, before = summarize(measurements["linear"])
            reference, after = summarize(measurements["soxr_hq"])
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
