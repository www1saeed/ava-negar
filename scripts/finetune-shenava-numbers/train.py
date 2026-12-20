"""Fine-tune Shenava 115M on CPU so it writes numbers (years) out as words.

usage: train.py NEMO TRAIN_MANIFEST VAL_MANIFEST OUT_DIR [--epochs N] [--lr LR] [--max-steps N]
Saves OUT_DIR/epoch-<n>.nemo after every epoch.
"""
import argparse
import json
import math
import time
from pathlib import Path

import lightning.pytorch as pl
import nemo.collections.asr as nemo_asr
import torch
from omegaconf import open_dict

parser = argparse.ArgumentParser()
parser.add_argument("nemo", type=Path)
parser.add_argument("train", type=Path)
parser.add_argument("val", type=Path)
parser.add_argument("out", type=Path)
parser.add_argument("--epochs", type=int, default=3)
parser.add_argument("--lr", type=float, default=3e-5)
parser.add_argument("--batch", type=int, default=8)
parser.add_argument("--max-steps", type=int, default=0, help="stop early (smoke test)")
parser.add_argument("--threads", type=int, default=24)
args = parser.parse_args()
args.out.mkdir(parents=True, exist_ok=True)
torch.set_num_threads(args.threads)
torch.manual_seed(74)

clips = sum(1 for _ in args.train.open(encoding="utf-8"))
steps_per_epoch = math.ceil(clips / args.batch)
total = args.max_steps or steps_per_epoch * args.epochs

model = nemo_asr.models.ASRModel.restore_from(str(args.nemo), map_location="cpu")
with open_dict(model.cfg):
    for key, path, shuffle in (("train_ds", args.train, True), ("validation_ds", args.val, False)):
        ds = model.cfg[key]
        ds.manifest_filepath = str(path)
        ds.batch_size = args.batch
        ds.num_workers = 0
        ds.shuffle = shuffle
        ds.is_tarred = False
        ds.use_lhotse = False
        ds.max_duration = 20.0
        if "bucketing_batch_size" in ds:
            ds.bucketing_batch_size = None
    model.cfg.optim.lr = args.lr
    model.cfg.optim.sched.warmup_steps = min(50, total // 10)
    model.cfg.optim.sched.max_steps = total
    model.cfg.optim.sched.min_lr = 1e-6
model.setup_training_data(model.cfg.train_ds)
model.setup_validation_data(model.cfg.validation_ds)
model.setup_optimization(model.cfg.optim)


class Progress(pl.Callback):
    def __init__(self):
        self.start = time.perf_counter()

    def on_train_batch_end(self, trainer, module, outputs, batch, batch_idx):
        step = trainer.global_step
        if step % 10 == 0 or step == total:
            loss = outputs["loss"].item() if isinstance(outputs, dict) else float("nan")
            elapsed = time.perf_counter() - self.start
            print(f"step {step}/{total} loss {loss:.3f} elapsed {elapsed / 60:.1f} min "
                  f"eta {elapsed / step * (total - step) / 60:.0f} min", flush=True)

    def on_validation_end(self, trainer, module):
        # Not on_validation_epoch_end: callbacks run before the model's hook that logs the WER.
        metrics = {k: round(float(v), 4) for k, v in trainer.callback_metrics.items() if "val" in k}
        print(f"epoch {trainer.current_epoch + 1} validation {json.dumps(metrics)}", flush=True)

    def on_train_epoch_end(self, trainer, module):
        path = args.out / f"epoch-{trainer.current_epoch + 1}.nemo"
        module.save_to(str(path))
        print(f"saved {path}", flush=True)


trainer = pl.Trainer(
    accelerator="cpu", devices=1, max_epochs=args.epochs, max_steps=total, logger=False,
    enable_checkpointing=False, enable_progress_bar=False, num_sanity_val_steps=0,
    callbacks=[Progress()], limit_val_batches=2 if args.max_steps else 1.0,
    gradient_clip_val=1.0,
)
model.set_trainer(trainer)
print(f"{clips} clips, {steps_per_epoch} steps per epoch, {total} steps, lr {args.lr}", flush=True)
trainer.fit(model)
