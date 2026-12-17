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
  download(id: string, onProgress?: ModelProgressCallback): Promise<void>;
  /** Lets the user pick a folder that contains the model files. `false` when cancelled. */
  importFromFolder(id: string, onProgress?: ModelProgressCallback): Promise<boolean>;
  remove(id: string): Promise<void>;
}
