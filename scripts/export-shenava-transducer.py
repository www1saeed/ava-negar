"""Export the verified Shenava 115M NeMo checkpoint, or a fine-tuned copy of it, for sherpa-onnx."""

import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import nemo.collections.asr as nemo_asr
import onnx
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic


MODEL_URL = "https://huggingface.co/Reza2kn/shenava-fa-fastconformer-115m"
CHECKPOINT_SHA256 = "3da63c8bd1f9a828c9e5f603718b598f786a416665754b1c1f037d378871a61d"


def sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def write_vocabularies(model, output: Path) -> None:
    vocabulary = model.joint.vocabulary
    tokens = "".join(f"{token} {index}\n" for index, token in enumerate(vocabulary))
    (output / "tokens.txt").write_text(
        tokens + f"<blk> {len(vocabulary)}\n", encoding="utf-8", newline="\n"
    )

    tokenizer = model.tokenizer.tokenizer
    bpe = "".join(
        f"{tokenizer.id_to_piece(index)}\t{tokenizer.get_score(index)}\n"
        for index in range(tokenizer.get_piece_size())
    )
    (output / "bpe.vocab").write_text(bpe, encoding="utf-8", newline="\n")


@torch.no_grad()
def export(checkpoint: Path, destination: Path, fine_tuned: bool = False, float_heads: bool = False) -> None:
    """Quantize to int8, all parts or (float_heads) only the encoder.

    A fine-tuned checkpoint skips the pin on the published SHA-256; the manifest records its own.
    The small decoder and joiner stay float with float_heads: int8 there loses digits of the years
    the numbers fine-tuning taught (docs/shenava-numbers-finetune.md).
    """
    checkpoint_sha256 = sha256(checkpoint)
    if not fine_tuned and checkpoint_sha256 != CHECKPOINT_SHA256:
        raise ValueError("Checkpoint does not match the published Shenava 115M SHA-256.")
    if destination.exists():
        raise FileExistsError(destination)
    destination.parent.mkdir(parents=True, exist_ok=True)

    model = nemo_asr.models.ASRModel.restore_from(str(checkpoint), map_location="cpu")
    model.eval()
    model.change_decoding_strategy(decoder_type="rnnt")
    model.set_export_config({"decoder_type": "rnnt"})

    # Match the metadata and quantization in the sherpa-onnx 2.0.4 NeMo exporter.
    normalize_type = model.cfg.preprocessor.normalize
    metadata = {
        "vocab_size": model.decoder.vocab_size,
        "normalize_type": "" if normalize_type == "NA" else normalize_type,
        "pred_rnn_layers": model.decoder.pred_rnn_layers,
        "pred_hidden": model.decoder.pred_hidden,
        "subsampling_factor": model.cfg.encoder.subsampling_factor,
        "model_type": "EncDecHybridRNNTCTCBPEModel",
        "version": "1",
        "model_author": "NeMo",
        "url": MODEL_URL,
        "comment": "Shenava 115M transducer export" + (" (fine-tuned)" if fine_tuned else ""),
    }

    with TemporaryDirectory(dir=destination.parent) as temp:
        work = Path(temp)
        bundle = work / "bundle"
        bundle.mkdir()
        write_vocabularies(model, bundle)
        for role, module in (
            ("encoder", model.encoder),
            ("decoder", model.decoder),
            ("joiner", model.joint),
        ):
            source = work / f"{role}.onnx"
            quantize = role == "encoder" or not float_heads
            target = bundle / (f"{role}.int8.onnx" if quantize else f"{role}.onnx")
            module.export(str(source))
            if role == "encoder":
                encoder = onnx.load(source)
                existing = {item.key: item.value for item in encoder.metadata_props}
                onnx.helper.set_model_props(
                    encoder, {**existing, **{key: str(value) for key, value in metadata.items()}}
                )
                onnx.save(encoder, source)
            if quantize:
                quantize_dynamic(str(source), str(target), weight_type=QuantType.QUInt8)
            else:
                source.rename(target)
            onnx.checker.check_model(str(target))

        manifest = {
            "model": MODEL_URL,
            "license": "Apache-2.0",
            "checkpointSha256": checkpoint_sha256,
            **({"baseCheckpointSha256": CHECKPOINT_SHA256} if fine_tuned else {}),
            "files": [
                {"fileName": file.name, "sizeBytes": file.stat().st_size, "sha256": sha256(file)}
                for file in sorted(bundle.iterdir())
            ],
        }
        (bundle / "manifest.json").write_text(
            json.dumps(manifest, indent=2) + "\n", encoding="utf-8", newline="\n"
        )
        bundle.rename(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument(
        "--fine-tuned", action="store_true", help="accept a checkpoint fine-tuned from the pinned one"
    )
    parser.add_argument(
        "--float-heads", action="store_true", help="quantize only the encoder; keep decoder and joiner float"
    )
    args = parser.parse_args()
    export(args.checkpoint.resolve(), args.destination.resolve(), args.fine_tuned, args.float_heads)
