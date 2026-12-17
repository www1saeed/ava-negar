import type { AsrModelSpec } from 'capacitor-offline-asr';
import type { SpeechModel } from '../../core/domain';

/**
 * Persian NeMo CTC model "Shenava Koochik" (114 M parameters, int8), exported for sherpa-onnx.
 * WER 7.5 % (golden-6669) / 10.6 % (FLEURS-fa). ~132 MB.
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

/** Smaller variant "Shenava Rizeh" (32 M, ~38 MB), WER 12.1 % / 14.5 %. Same license note. */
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

/** Models offered in the settings, best Persian accuracy first. The first one is the default. */
export const ASR_MODEL_CATALOG: readonly CatalogEntry[] = [
  {
    spec: FA_SHENAVA_KOOCHIK,
    model: {
      id: FA_SHENAVA_KOOCHIK.id,
      name: 'Shenava Koochik',
      sizeBytes: total(FA_SHENAVA_KOOCHIK),
      werPercent: 10.6,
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
      werPercent: 14.5,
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

export function catalogEntry(id: string): CatalogEntry {
  const entry = ASR_MODEL_CATALOG.find((e) => e.model.id === id);
  if (!entry) throw new Error(`Unknown speech model: ${id}`);
  return entry;
}
