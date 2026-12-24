import type { DownloadProgressEvent, OfflineAsrPlugin } from 'capacitor-offline-asr';
import { DownloadCancelledError } from '../../core/domain';
import { memoryStore } from '../platform/key-value-store';
import { ACTIVE_MODEL_KEY } from './catalog-model-manager';
import { ASR_MODEL_CATALOG, RETIRED_ASR_MODELS } from './asr-models';
import { CapacitorSherpaOnnxAdapter } from './capacitor-sherpa-onnx.adapter';
import { CapacitorSpeechModelManager } from './capacitor-speech-model-manager';

const [KOOCHIK, RIZEH] = ASR_MODEL_CATALOG;

function fakePlugin() {
  let listener: ((e: DownloadProgressEvent) => void) | undefined;
  const remove = vi.fn(async () => undefined);
  const info = { available: true, path: '/data/models/x', sizeBytes: 42 };
  const emit = (modelId: string, percent: number) =>
    listener?.({ modelId, percent, receivedBytes: 1, totalBytes: 2 });
  const plugin = {
    getModelInfo: vi.fn(async () => info),
    downloadModel: vi.fn(async () => {
      emit(RIZEH.model.id, 99); // other model: ignored
      emit(KOOCHIK.model.id, 40);
      return info;
    }),
    importModel: vi.fn(async () => ({ ...info, cancelled: false })),
    deleteModel: vi.fn(async () => undefined),
    cancelDownload: vi.fn(async () => undefined),
    loadModel: vi.fn(async () => undefined),
    transcribe: vi.fn(async () => ({ text: 'x', elapsedMs: 1, audioMs: 1 })),
    addListener: vi.fn(async (_n: string, l: (e: DownloadProgressEvent) => void) => {
      listener = l;
      return { remove };
    }),
  } as unknown as OfflineAsrPlugin;
  return { plugin, remove };
}

describe('CapacitorSpeechModelManager', () => {
  const REPLACED = RETIRED_ASR_MODELS[0].model.id;
  const SUCCESSOR = RETIRED_ASR_MODELS[0].successor;

  it('deletes a replaced model once its successor is installed; a failure does not stop the start', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.deleteModel).mockRejectedValueOnce(new Error('io'));
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await expect(manager.restore()).resolves.toBeUndefined();
    await vi.waitFor(() => expect(plugin.deleteModel).toHaveBeenCalledWith({ modelId: REPLACED }));
  });

  it('deletes nothing when no replaced model is on the device', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.getModelInfo).mockResolvedValue({ available: false, path: '', sizeBytes: 0 });
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await manager.restore();
    await new Promise((resolve) => setTimeout(resolve));
    expect(plugin.deleteModel).not.toHaveBeenCalled();
  });

  it('carries a saved choice of a replaced model over to its successor', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.getModelInfo).mockResolvedValue({ available: false, path: '', sizeBytes: 0 });
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, REPLACED);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    expect(manager.activeModelId()).toBe(SUCCESSOR);
    expect(await prefs.get(ACTIVE_MODEL_KEY)).toBe(SUCCESSOR);
  });

  it('recognizes with the replaced model until its successor is installed', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => ({
      available: model.id === REPLACED,
      path: '',
      sizeBytes: 0,
    }));
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, REPLACED);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    expect(manager.activeModelId()).toBe(SUCCESSOR);
    expect(manager.engineModelId()).toBe(REPLACED);
    expect(manager.activeSpec().id).toBe(REPLACED);
    await new Promise((resolve) => setTimeout(resolve));
    expect(plugin.deleteModel).not.toHaveBeenCalled();

    await manager.download(SUCCESSOR);
    expect(manager.engineModelId()).toBe(SUCCESSOR);
    expect(manager.activeSpec().id).toBe(SUCCESSOR);
    await vi.waitFor(() => expect(plugin.deleteModel).toHaveBeenCalledWith({ modelId: REPLACED }));
  });

  it.each([REPLACED, null])(
    'a saved choice without restore (%s) still finds the stand-in',
    async (saved) => {
      const { plugin } = fakePlugin();
      vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => ({
        available: model.id === REPLACED,
        path: '',
        sizeBytes: 0,
      }));
      const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
      await manager.useSavedChoice(saved);
      expect(manager.activeModelId()).toBe(SUCCESSOR);
      expect(manager.engineModelId()).toBe(REPLACED);
    },
  );

  it('a saved choice that is unknown keeps the current model', async () => {
    const { plugin } = fakePlugin();
    const other = ASR_MODEL_CATALOG[1].model.id;
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await manager.useSavedChoice(other);
    await manager.useSavedChoice('removed-model');
    expect(manager.activeModelId()).toBe(other);
  });

  it('choosing the successor again brings the stand-in back', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => ({
      available: model.id === REPLACED,
      path: '',
      sizeBytes: 0,
    }));
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, REPLACED);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    const other = ASR_MODEL_CATALOG[1].model.id;
    await manager.setActiveModel(other);
    expect(manager.engineModelId()).toBe(other);
    await manager.setActiveModel(SUCCESSOR);
    expect(manager.engineModelId()).toBe(REPLACED);
    await expect(manager.setActiveModel(REPLACED)).rejects.toThrow('Unknown speech model');
  });

  it('choosing the successor waits for the start to delete the replaced model', async () => {
    const { plugin } = fakePlugin();
    const other = ASR_MODEL_CATALOG[1].model.id;
    let deleted = false;
    let finishDelete = () => undefined as void;
    vi.mocked(plugin.deleteModel).mockImplementation(
      () => new Promise<void>((resolve) => (finishDelete = () => ((deleted = true), resolve()))),
    );
    vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => {
      const available = model.id === other || (model.id === REPLACED && !deleted);
      return { available, path: '', sizeBytes: available ? 1 : 0 };
    });
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, other);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    await vi.waitFor(() => expect(plugin.deleteModel).toHaveBeenCalledWith({ modelId: REPLACED }));

    const choice = manager.setActiveModel(SUCCESSOR);
    await new Promise((resolve) => setTimeout(resolve)); // the deletion is still running
    finishDelete();
    await choice;
    expect(manager.engineModelId()).toBe(SUCCESSOR); // not the deleted export
  });

  it('keeps the replaced model when the successor is chosen while the start decides', async () => {
    const { plugin } = fakePlugin();
    const other = ASR_MODEL_CATALOG[1].model.id;
    let open = () => undefined as void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let otherChecks = 0;
    vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => {
      // The cleanup's check of the chosen model (the second one) waits for the new choice.
      if (model.id === other && ++otherChecks === 2) await gate;
      const available = model.id === other || model.id === REPLACED;
      return { available, path: '', sizeBytes: available ? 1 : 0 };
    });
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, other);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    await vi.waitFor(() => expect(otherChecks).toBe(2));

    const choice = manager.setActiveModel(SUCCESSOR);
    open();
    await choice;
    expect(plugin.deleteModel).not.toHaveBeenCalled();
    expect(manager.engineModelId()).toBe(REPLACED);
  });

  it('a later choice wins over a stand-in lookup still running', async () => {
    const { plugin } = fakePlugin();
    const other = ASR_MODEL_CATALOG[1].model.id;
    let open = () => undefined as void;
    let gate: Promise<void> | null = null;
    vi.mocked(plugin.getModelInfo).mockImplementation(async ({ model }) => {
      if (model.id === REPLACED && gate) await gate;
      const available = model.id === other || model.id === REPLACED;
      return { available, path: '', sizeBytes: available ? 1 : 0 };
    });
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, other);
    const manager = new CapacitorSpeechModelManager(plugin, prefs);
    await manager.restore();
    await vi.waitFor(() => expect(plugin.deleteModel).toHaveBeenCalled()); // the start's cleanup

    gate = new Promise<void>((resolve) => (open = resolve));
    const back = manager.setActiveModel(SUCCESSOR); // waits in the stand-in lookup
    await vi.waitFor(() =>
      expect(plugin.getModelInfo).toHaveBeenLastCalledWith({ model: RETIRED_ASR_MODELS[0].spec }),
    );
    await manager.setActiveModel(other);
    open();
    await back;
    expect(manager.activeModelId()).toBe(other);
    expect(manager.engineModelId()).toBe(other);
  });

  it('maps plugin info to the model state', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    expect(await manager.state(KOOCHIK.model.id)).toEqual({ installed: true, bytesOnDevice: 42 });
    expect(plugin.getModelInfo).toHaveBeenCalledWith({ model: KOOCHIK.spec });
  });

  it('reports progress of the requested model only and removes the listener', async () => {
    const { plugin, remove } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    const progress = vi.fn();
    await manager.download(KOOCHIK.model.id, progress);
    expect(progress.mock.calls).toEqual([[40]]);
    expect(remove).toHaveBeenCalled();
  });

  it('asks the plugin to cancel an aborted download and reports it as cancelled', async () => {
    const { plugin } = fakePlugin();
    let reject: (e: unknown) => void = () => undefined;
    vi.mocked(plugin.downloadModel).mockImplementationOnce(
      () => new Promise((_, r) => (reject = r)),
    );
    vi.mocked(plugin.cancelDownload).mockImplementationOnce(async () => {
      reject(Object.assign(new Error('Download cancelled'), { code: 'CANCELLED' }));
    });
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    const abort = new AbortController();
    const done = manager.download(KOOCHIK.model.id, undefined, abort.signal);
    await Promise.resolve();
    abort.abort();
    await expect(done).rejects.toBeInstanceOf(DownloadCancelledError);
    expect(plugin.cancelDownload).toHaveBeenCalledWith({ modelId: KOOCHIK.spec.id });
  });

  it('keeps a real download error as it is', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.downloadModel).mockRejectedValueOnce(
      Object.assign(new Error('HTTP 500'), { code: 'DOWNLOAD_FAILED' }),
    );
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await expect(
      manager.download(KOOCHIK.model.id, undefined, new AbortController().signal),
    ).rejects.toThrow('HTTP 500');
    expect(plugin.cancelDownload).not.toHaveBeenCalled();
  });

  it('passes on that the storage is full instead of blaming the network', async () => {
    const { plugin } = fakePlugin();
    vi.mocked(plugin.downloadModel).mockRejectedValueOnce(
      Object.assign(new Error('NO_SPACE: 153 MB'), { code: 'DOWNLOAD_FAILED' }),
    );
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await expect(manager.download(KOOCHIK.model.id)).rejects.toThrow(/^NO_SPACE: 153 MB$/);
  });

  it('imports via the folder picker and reports a cancel', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    expect(await manager.importFromFolder(KOOCHIK.model.id)).toBe(true);
    expect(plugin.importModel).toHaveBeenCalledWith({ model: KOOCHIK.spec });

    vi.mocked(plugin.importModel).mockResolvedValueOnce({
      available: false,
      path: '',
      sizeBytes: 0,
      cancelled: true,
    });
    expect(await manager.importFromFolder(KOOCHIK.model.id)).toBe(false);
  });

  it('fetches the hotwords vocabulary only for an installed model that lacks it', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    const transducer = ASR_MODEL_CATALOG.find((e) => e.model.hotwords)!;
    const info = vi.mocked(plugin.getModelInfo);
    const state = (available: boolean, optionalComplete: boolean) => ({
      available,
      optionalComplete,
      path: '/m',
      sizeBytes: 1,
    });

    info.mockResolvedValueOnce(state(true, false));
    await manager.completeOptionalFiles(transducer.model.id);
    expect(plugin.downloadModel).toHaveBeenCalledWith({ model: transducer.spec });

    vi.mocked(plugin.downloadModel).mockClear();
    info.mockResolvedValueOnce(state(true, true));
    await manager.completeOptionalFiles(transducer.model.id);
    info.mockResolvedValueOnce(state(false, false));
    await manager.completeOptionalFiles(transducer.model.id);
    expect(plugin.downloadModel).not.toHaveBeenCalled();
  });

  it('trusts the plugin on whether the vocabulary is complete, not the folder size', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    const transducer = ASR_MODEL_CATALOG.find((e) => e.model.hotwords)!;
    const info = vi.mocked(plugin.getModelInfo);
    // A damaged, larger vocabulary: the folder is big enough, but the file is wrong.
    info.mockResolvedValueOnce({
      available: true,
      optionalComplete: false,
      path: '/m',
      sizeBytes: 999_999_999,
    });
    expect(await manager.hasOptionalFiles(transducer.model.id)).toBe(false);
    info.mockResolvedValueOnce({
      available: true,
      optionalComplete: true,
      path: '/m',
      sizeBytes: 1,
    });
    expect(await manager.hasOptionalFiles(transducer.model.id)).toBe(true);
  });

  it('deletes by id and rejects unknown ids', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    await manager.remove(RIZEH.model.id);
    expect(plugin.deleteModel).toHaveBeenCalledWith({ modelId: RIZEH.model.id });
    await expect(manager.remove('nope')).rejects.toThrow('Unknown speech model');
  });

  it('the engine transcribes with the currently active model', async () => {
    const { plugin } = fakePlugin();
    const manager = new CapacitorSpeechModelManager(plugin, memoryStore());
    const engine = new CapacitorSherpaOnnxAdapter(plugin, () => manager.activeSpec());
    await manager.setActiveModel(RIZEH.model.id);
    await engine.transcribeAudioFile('/a.wav');
    expect(plugin.transcribe).toHaveBeenCalledWith(expect.objectContaining({ model: RIZEH.spec }));
  });
});
