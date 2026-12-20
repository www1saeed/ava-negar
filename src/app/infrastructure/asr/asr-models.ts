import type { AsrModelSpec } from 'capacitor-offline-asr';
import type { SpeechModel } from '../../core/domain';

/**
 * Persian NeMo CTC model "Shenava Koochik" (114 M parameters, int8), exported for sherpa-onnx.
 * Model card: WER 7.5 % (golden-6669) / 10.6 % (FLEURS-fa). ~132 MB.
 *
 * LICENSE: the sherpa-onnx export is tagged cc-by-nc-4.0 (non-commercial) on Hugging Face,
 * the base model Reza2kn/Shenava-Koochik-v1.0 apache-2.0. Clarify before a commercial release.
 */
export const FA_SHENAVA_KOOCHIK: AsrModelSpec = {
  id: 'fa-shenava-koochik-v1.0-int8',
  type: 'nemo_ctc',
  language: 'fa',
  files: [
    {
      role: 'model',
      fileName: 'model.int8.onnx',
      url: 'https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26/resolve/main/model.int8.onnx',
      sha256: '9d487fc2aa8cdb742a6e2f000be4c25e6b620faf73c9a335fdb310cc7879182e',
      sizeBytes: 131_886_784,
    },
    {
      role: 'tokens',
      fileName: 'tokens.txt',
      url: 'https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-koochik-v1.0-non-streaming-int8-2026-06-26/resolve/main/tokens.txt',
      sha256: '8e192963f6e666dfa5721e5cbd4710bc1ef592460a45f08cefc94b2db16a6954',
      sizeBytes: 12_236,
    },
  ],
};

/**
 * Persian NeMo transducer "Shenava 115M" (Reza2kn/shenava-fa-fastconformer-115m, Apache-2.0),
 * fine-tuned on FLEURS fa (CC-BY-4.0) to write spoken numbers such as years out in words, and
 * exported for sherpa-onnx with scripts/export-shenava-transducer.py --fine-tuned --float-heads:
 * int8 encoder, float decoder and joiner. ~152 MB. The default: greedy search, same speed as
 * Koochik; see docs/shenava-numbers-finetune.md. The URLs are pinned to one commit of the export
 * repository. The id changed with the fine-tune; the earlier export is in RETIRED_ASR_MODELS.
 */
export const FA_SHENAVA_115M_TRANSDUCER: AsrModelSpec = {
  id: 'fa-shenava-115m-numbers-transducer',
  type: 'nemo_transducer',
  language: 'fa',
  files: [
    {
      role: 'encoder',
      fileName: 'encoder.int8.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer/resolve/6ec930a1c3ded458f9edfff44558872d9caf2b92/encoder.int8.onnx',
      sha256: 'b1c49900cf81601d130540d77faf63a27dfaa13c351db997de46c7c9ae6414df',
      sizeBytes: 131_090_657,
    },
    {
      role: 'decoder',
      fileName: 'decoder.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer/resolve/6ec930a1c3ded458f9edfff44558872d9caf2b92/decoder.onnx',
      sha256: 'af1e4ec2eceffa2e5cbb13b40e7047fa772cd6693c4c0b200f591a11593e8125',
      sizeBytes: 15_753_086,
    },
    {
      role: 'joiner',
      fileName: 'joiner.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer/resolve/6ec930a1c3ded458f9edfff44558872d9caf2b92/joiner.onnx',
      sha256: 'f1e61e4bebea037cb81107ab4aceeaa20d8a5ada80d63e0cdab6c6ac061fbe87',
      sizeBytes: 5_584_034,
    },
    {
      role: 'tokens',
      fileName: 'tokens.txt',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer/resolve/6ec930a1c3ded458f9edfff44558872d9caf2b92/tokens.txt',
      sha256: '9fdf2c0e7a00b1d6ce223a32a6e5e62a60a08767058d26c5f96021cd000ddda8',
      sizeBytes: 11_862,
    },
    {
      role: 'bpeVocab',
      fileName: 'bpe.vocab',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-numbers-transducer/resolve/6ec930a1c3ded458f9edfff44558872d9caf2b92/bpe.vocab',
      sha256: 'd45cf35573d8b92bda04a5eb53440ef49ec5e155cabb916b43edac3830c2c06e',
      sizeBytes: 14_919,
    },
  ],
};

/** Smaller variant "Shenava Rizeh" (32 M, ~38 MB), card WER 12.1 % / 14.5 %. Same license note. */
export const FA_SHENAVA_RIZEH: AsrModelSpec = {
  id: 'fa-shenava-rizeh-v1.0-int8',
  type: 'nemo_ctc',
  language: 'fa',
  files: [
    {
      role: 'model',
      fileName: 'model.int8.onnx',
      url: 'https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-rizeh-v1.0-non-streaming-int8-2026-06-26/resolve/main/model.int8.onnx',
      sha256: '6bdd4ab80626ddfe0b19338a5c96fcc4f2021ad78899cece20a805a48dc5250d',
      sizeBytes: 38_183_269,
    },
    {
      role: 'tokens',
      fileName: 'tokens.txt',
      url: 'https://huggingface.co/mah92/sherpa-onnx-nemo-ctc-fa-shenava-rizeh-v1.0-non-streaming-int8-2026-06-26/resolve/main/tokens.txt',
      sha256: '8e192963f6e666dfa5721e5cbd4710bc1ef592460a45f08cefc94b2db16a6954',
      sizeBytes: 12_236,
    },
  ],
};

/**
 * Multilingual Whisper small (int8) with language `fa`. MIT-licensed, ~375 MB, needs more RAM
 * and is reported to be clearly less accurate for Persian than the Shenava models.
 */
export const WHISPER_SMALL_FA: AsrModelSpec = {
  id: 'whisper-small-int8',
  type: 'whisper',
  language: 'fa',
  files: [
    {
      role: 'encoder',
      fileName: 'small-encoder.int8.onnx',
      url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-encoder.int8.onnx',
      sha256: '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
      sizeBytes: 112_442_483,
    },
    {
      role: 'decoder',
      fileName: 'small-decoder.int8.onnx',
      url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-decoder.int8.onnx',
      sha256: 'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
      sizeBytes: 262_226_114,
    },
    {
      role: 'tokens',
      fileName: 'small-tokens.txt',
      url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/main/small-tokens.txt',
      sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
      sizeBytes: 816_730,
    },
  ],
};

export interface CatalogEntry {
  readonly model: SpeechModel;
  readonly spec: AsrModelSpec;
}

const total = (spec: AsrModelSpec) => spec.files.reduce((sum, f) => sum + (f.sizeBytes ?? 0), 0);

/**
 * Models offered in the settings. The first one is the default.
 * werPercent: Persian FLEURS test split, all 324 sentences, greedy search, ZWNJ as a word break
 * (scripts/benchmark-shenava-transducer.py). The model cards use another normalizer.
 */
export const ASR_MODEL_CATALOG: readonly CatalogEntry[] = [
  {
    spec: FA_SHENAVA_115M_TRANSDUCER,
    model: {
      id: FA_SHENAVA_115M_TRANSDUCER.id,
      name: 'Shenava 115M',
      sizeBytes: total(FA_SHENAVA_115M_TRANSDUCER),
      werPercent: 12.5,
      license: 'Apache-2.0',
      commercialUse: true,
      hotwords: true,
    },
  },
  {
    spec: FA_SHENAVA_KOOCHIK,
    model: {
      id: FA_SHENAVA_KOOCHIK.id,
      name: 'Shenava Koochik',
      sizeBytes: total(FA_SHENAVA_KOOCHIK),
      werPercent: 13.2,
      license: 'cc-by-nc-4.0',
      commercialUse: false,
    },
  },
  {
    spec: FA_SHENAVA_RIZEH,
    model: {
      id: FA_SHENAVA_RIZEH.id,
      name: 'Shenava Rizeh',
      sizeBytes: total(FA_SHENAVA_RIZEH),
      werPercent: 17.4,
      license: 'cc-by-nc-4.0',
      commercialUse: false,
    },
  },
  {
    spec: WHISPER_SMALL_FA,
    model: {
      id: WHISPER_SMALL_FA.id,
      name: 'Whisper small',
      sizeBytes: total(WHISPER_SMALL_FA),
      license: 'MIT',
      commercialUse: true,
    },
  },
];

export const DEFAULT_ASR_MODEL = ASR_MODEL_CATALOG[0].spec;

/** A model an earlier version offered, with the catalog model that replaced it. */
export interface RetiredCatalogEntry extends CatalogEntry {
  readonly successor: string;
}

/** The first Shenava 115M export (all int8), before the numbers fine-tune. */
const FA_SHENAVA_115M_TRANSDUCER_V1: AsrModelSpec = {
  id: 'fa-shenava-115m-transducer-int8',
  type: 'nemo_transducer',
  language: 'fa',
  files: [
    {
      role: 'encoder',
      fileName: 'encoder.int8.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8/resolve/558348a5d75cb2660519eded1ca08a8c6633bbe5/encoder.int8.onnx',
      sha256: '7c78369fc9c6de7ed4580ea5e9c7d7dc444f8693e507bd1f1b563b91afd8bedb',
      sizeBytes: 131_090_644,
    },
    {
      role: 'decoder',
      fileName: 'decoder.int8.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8/resolve/558348a5d75cb2660519eded1ca08a8c6633bbe5/decoder.int8.onnx',
      sha256: '8d2a3d7be21df8b1e56f27a63638e5202e4943bb5eac6577b6a113afec944419',
      sizeBytes: 3_955_863,
    },
    {
      role: 'joiner',
      fileName: 'joiner.int8.onnx',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8/resolve/558348a5d75cb2660519eded1ca08a8c6633bbe5/joiner.int8.onnx',
      sha256: '9ee672bb5498d6665c042a6ac7730b12b3932ac5dbf4f9971af58cdebc3b4f16',
      sizeBytes: 1_408_182,
    },
    {
      role: 'tokens',
      fileName: 'tokens.txt',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8/resolve/558348a5d75cb2660519eded1ca08a8c6633bbe5/tokens.txt',
      sha256: '9fdf2c0e7a00b1d6ce223a32a6e5e62a60a08767058d26c5f96021cd000ddda8',
      sizeBytes: 11_862,
    },
    {
      role: 'bpeVocab',
      fileName: 'bpe.vocab',
      url: 'https://huggingface.co/1saeed/sherpa-onnx-shenava-fa-115m-transducer-int8/resolve/558348a5d75cb2660519eded1ca08a8c6633bbe5/bpe.vocab',
      sha256: 'd45cf35573d8b92bda04a5eb53440ef49ec5e155cabb916b43edac3830c2c06e',
      sizeBytes: 14_919,
    },
  ],
};

/**
 * Models an earlier version offered. The settings no longer list them, but an installed one keeps
 * recognizing while its successor, now the chosen model, is not on the device: an update must not
 * leave an offline device without speech recognition. Its files are deleted once the successor is
 * installed.
 */
export const RETIRED_ASR_MODELS: readonly RetiredCatalogEntry[] = [
  {
    spec: FA_SHENAVA_115M_TRANSDUCER_V1,
    model: {
      id: FA_SHENAVA_115M_TRANSDUCER_V1.id,
      name: 'Shenava 115M',
      sizeBytes: total(FA_SHENAVA_115M_TRANSDUCER_V1),
      werPercent: 12.5,
      license: 'Apache-2.0',
      commercialUse: true,
      hotwords: true,
    },
    successor: FA_SHENAVA_115M_TRANSDUCER.id,
  },
];

/** The entry of a catalog model, or of a retired one (RETIRED_ASR_MODELS). */
export function catalogEntry(id: string): CatalogEntry {
  const entry =
    ASR_MODEL_CATALOG.find((e) => e.model.id === id) ??
    RETIRED_ASR_MODELS.find((e) => e.model.id === id);
  if (!entry) throw new Error(`Unknown speech model: ${id}`);
  return entry;
}
