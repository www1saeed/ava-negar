/** The user cancelled a model download. Not a failure: the model is simply not on the device. */
export class DownloadCancelledError extends Error {
  override readonly name = 'DownloadCancelledError';
  constructor() {
    super('CANCELLED');
  }
}

/** Whether `e` is a cancelled download: ours, a fetch aborted by its signal, or the plugin's code. */
export function isDownloadCancelled(e: unknown): boolean {
  if (e instanceof DownloadCancelledError) return true;
  if (typeof e !== 'object' || e === null) return false;
  const { name, code } = e as { name?: unknown; code?: unknown };
  return name === 'AbortError' || code === 'CANCELLED';
}

/** A speech model the user can choose, download, import and delete. */
export interface SpeechModel {
  readonly id: string;
  /** Display name, e.g. "Shenava Koochik". */
  readonly name: string;
  /** Total download size in bytes. */
  readonly sizeBytes: number;
  /** Word error rate in percent on FLEURS-fa, if known (lower is better). */
  readonly werPercent?: number;
  /** SPDX-like license id, e.g. "cc-by-nc-4.0" or "MIT". */
  readonly license: string;
  /** False when the license forbids commercial use. */
  readonly commercialUse: boolean;
  /** The model can favour terms from the user's hotword list. */
  readonly hotwords?: boolean;
}

export interface SpeechModelState {
  /** All files are on the device and complete. */
  readonly installed: boolean;
  /** Bytes already on the device (also partial downloads). */
  readonly bytesOnDevice: number;
}

export type ModelProgressCallback = (percent: number) => void;

/**
 * Port: the set of available speech models and which one the engine uses.
 * Downloading is a one-time network step; importing works fully offline.
 */
export interface SpeechModelManager {
  readonly models: readonly SpeechModel[];
  /** Restores the persisted choice; call once at startup. */
  restore(): Promise<void>;
  activeModelId(): string;
  setActiveModel(id: string): Promise<void>;
  state(id: string): Promise<SpeechModelState>;
  /**
   * Downloads the model once. Aborting `signal` stops it, removes the partial files and rejects
   * with a {@link DownloadCancelledError}.
   */
  download(id: string, onProgress?: ModelProgressCallback, signal?: AbortSignal): Promise<void>;
  /** Lets the user pick a folder that contains the model files. `false` when cancelled. */
  importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean>;
  remove(id: string): Promise<void>;
  /** The user's terms to favour, normalized; used by models that support hotwords. */
  hotwords(): readonly string[];
  /** Normalizes and saves the terms (one per line); returns what was kept. */
  setHotwords(text: string): Promise<readonly string[]>;
  /** Whether words from learned corrections are favoured too (off by default: it is slower). */
  useLearnedHotwords(): boolean;
  setUseLearnedHotwords(on: boolean): Promise<void>;
  /** The words of the current learned corrections, most important first; replaced on change. */
  setLearnedHotwords(values: readonly string[]): void;
}
