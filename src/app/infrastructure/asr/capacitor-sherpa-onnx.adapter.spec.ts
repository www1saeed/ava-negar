import type {
  AsrModelSpec,
  DownloadProgressEvent,
  OfflineAsrPlugin,
  TranscriptionProgressEvent,
} from 'capacitor-offline-asr';
import { FA_SHENAVA_115M_TRANSDUCER, FA_SHENAVA_KOOCHIK, WHISPER_SMALL_FA } from './asr-models';
import { CapacitorSherpaOnnxAdapter } from './capacitor-sherpa-onnx.adapter';

const MODEL: AsrModelSpec = {
  id: 'test-model',
  type: 'nemo_ctc',
  files: [
    { role: 'model', fileName: 'model.onnx', url: 'https://example.invalid/model.onnx' },
    { role: 'tokens', fileName: 'tokens.txt', url: 'https://example.invalid/tokens.txt' },
  ],
};

function fakePlugin(overrides: Partial<OfflineAsrPlugin> = {}) {
  let progressListener: ((e: DownloadProgressEvent) => void) | undefined;
  const remove = vi.fn(async () => undefined);
  const info = { available: true, path: '/data/models/test-model', sizeBytes: 1 };
  const plugin = {
    checkPermissions: vi.fn(async () => ({ microphone: 'granted' as const })),
    requestPermissions: vi.fn(async () => ({ microphone: 'granted' as const })),
    getModelInfo: vi.fn(async () => info),
    downloadModel: vi.fn(async () => {
      const base = { receivedBytes: 1, totalBytes: 2, percent: 50 };
      progressListener?.({ ...base, modelId: 'other-model', percent: 99 }); // must be ignored
      progressListener?.({ ...base, modelId: 'test-model' });
      return info;
    }),
    importModel: vi.fn(),
    deleteModel: vi.fn(),
    loadModel: vi.fn(async () => undefined),
    startRecording: vi.fn(async () => undefined),
    discardRecording: vi.fn(async () => undefined),
    deleteRecording: vi.fn(async () => undefined),
    getRecordings: vi.fn(async () => ({ recordings: [] })),
    stopRecording: vi.fn(async () => ({ filePath: '/data/rec.wav', durationMs: 1500 })),
    transcribe: vi.fn(async () => ({ text: '  سلام  ', elapsedMs: 10, audioMs: 1500 })),
    addListener: vi.fn(async (_name: string, listener: (e: DownloadProgressEvent) => void) => {
      progressListener = listener;
      return { remove };
    }),
    removeAllListeners: vi.fn(),
    ...overrides,
  } as unknown as OfflineAsrPlugin;
  return { plugin, remove };
}

describe('CapacitorSherpaOnnxAdapter', () => {
  it('asks the plugin for the configured model and warms it up', async () => {
    const { plugin } = fakePlugin();
    expect(await new CapacitorSherpaOnnxAdapter(plugin, MODEL).isModelDownloaded()).toBe(true);
    expect(plugin.getModelInfo).toHaveBeenCalledWith({ model: MODEL });
    expect(plugin.loadModel).toHaveBeenCalledWith({ model: MODEL, threads: 2 });
  });

  it('offers what an earlier run left behind and does not let a new recording delete it', async () => {
    const left = { filePath: '/data/rec-1.wav', durationMs: 9, interrupted: true };
    const { plugin } = fakePlugin({ getRecordings: vi.fn(async () => ({ recordings: [left] })) });
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    await engine.startRecording(); // Before anyone has asked for them.
    expect(plugin.startRecording).toHaveBeenCalledWith({ keep: ['/data/rec-1.wav'] });
    await engine.discardRecording();
    await engine.restoreRecordings();
    expect(engine.keptRecordings()).toBe(1);
    expect(await engine.transcribeKeptRecording()).toMatchObject({ interrupted: true });
    expect(engine.keptRecordings()).toBe(0);
  });

  it('keeps a recording to listen to only when asked, until it is released', async () => {
    const { plugin } = fakePlugin({
      keepRecording: vi.fn(async () => ({ filePath: '/data/heard/rec.wav' })),
    });
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    await engine.startRecording();
    expect((await engine.stopAndTranscribe()).audio).toBeUndefined();
    expect(plugin.keepRecording).not.toHaveBeenCalled();

    vi.mocked(plugin.deleteRecording).mockClear();
    await engine.startRecording();
    const { audio } = await engine.stopAndTranscribe({ keepAudio: true });
    expect(audio?.url).toContain('/data/heard/rec.wav');
    expect(engine.keptRecordings()).toBe(0);
    expect(plugin.deleteRecording).not.toHaveBeenCalledWith({ filePath: '/data/heard/rec.wav' });
    audio!.release();
    expect(plugin.deleteRecording).toHaveBeenCalledWith({ filePath: '/data/heard/rec.wav' });
  });

  it('gives the text of a recording also when it cannot be kept, and deletes it', async () => {
    const { plugin } = fakePlugin({
      keepRecording: vi.fn(async () => Promise.reject(new Error('disk'))),
    });
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    await engine.startRecording();
    expect(await engine.stopAndTranscribe({ keepAudio: true })).toMatchObject({ rawText: 'سلام' });
    expect(plugin.deleteRecording).toHaveBeenCalledWith({ filePath: '/data/rec.wav' });
  });

  it('never deletes a file of the user', async () => {
    const { plugin } = fakePlugin();
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    const { audio } = await engine.transcribeAudioFile('content://a/1', { keepAudio: true });
    audio!.release();
    expect(plugin.deleteRecording).not.toHaveBeenCalled();
  });

  it('keeps the file of a recording that failed and tries it again', async () => {
    const { plugin } = fakePlugin();
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    vi.mocked(plugin.transcribe).mockRejectedValueOnce(new Error('native failure'));
    await engine.startRecording();
    await expect(engine.stopAndTranscribe()).rejects.toMatchObject({ code: 'TRANSCRIBE_FAILED' });
    expect(engine.keptRecordings()).toBe(1);

    // A further recording must not delete it, and works on its own.
    await engine.startRecording();
    expect(plugin.startRecording).toHaveBeenLastCalledWith({ keep: ['/data/rec.wav'] });
    await engine.stopAndTranscribe();
    expect(engine.keptRecordings()).toBe(1);

    expect((await engine.transcribeKeptRecording()).rawText).toBe('سلام');
    expect(engine.keptRecordings()).toBe(0);
  });

  it('reports pieces, asks the plugin to cancel and keeps the recording', async () => {
    const { plugin } = fakePlugin();
    let report!: (e: TranscriptionProgressEvent) => void;
    const remove = vi.fn(async () => undefined);
    plugin.addListener = vi.fn(async (_: string, listener: typeof report) => {
      report = listener;
      return { remove };
    }) as unknown as OfflineAsrPlugin['addListener'];
    let fail!: (e: unknown) => void;
    vi.mocked(plugin.transcribe).mockReturnValue(new Promise((_, reject) => (fail = reject)));
    plugin.cancelTranscription = vi.fn(async () =>
      fail(Object.assign(new Error('Cancelled'), { code: 'CANCELLED' })),
    );
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    const onProgress = vi.fn();
    const abort = new AbortController();
    await engine.startRecording();
    const done = engine.stopAndTranscribe({ onProgress, signal: abort.signal });
    await vi.waitFor(() => expect(plugin.transcribe).toHaveBeenCalled());
    report({ text: 'یک', tokens: [' یک'], times: [70], audioMs: 25_000, totalMs: 100_000 });
    report({ text: '', audioMs: 50_000, totalMs: 100_000 });
    report({ text: 'دو', audioMs: 75_000, totalMs: 100_000 });
    report({ text: 'سه', audioMs: 130_000, totalMs: 100_000 }); // Longer than the header says.
    expect(onProgress.mock.calls.map(([p]) => p)).toEqual([
      { rawText: 'یک', words: [{ start: 70, end: 70 }], percent: 25 },
      { rawText: 'یک', words: [{ start: 70, end: 70 }], percent: 50 },
      { rawText: 'یک دو', words: [{ start: 70, end: 70 }, null], percent: 75 },
      { rawText: 'یک دو سه', words: [{ start: 70, end: 70 }, null, null], percent: 100 },
    ]);
    abort.abort();
    await expect(done).rejects.toBeDefined();
    expect(remove).toHaveBeenCalled();
    expect(plugin.deleteRecording).not.toHaveBeenCalled();
    expect(engine.keptRecordings()).toBe(1);

    // Short audio in a single piece shows no progress.
    onProgress.mockClear();
    vi.mocked(plugin.transcribe).mockImplementationOnce(async () => {
      const spoken = { tokens: [' ی', 'ک'], times: [70, 90] };
      report({ text: 'یک', ...spoken, audioMs: 1_490, totalMs: 1_500 });
      return { text: ' یک', ...spoken, elapsedMs: 1, audioMs: 1_490 };
    });
    expect(await engine.transcribeAudioFile('/short.wav', { onProgress })).toEqual({
      rawText: 'یک',
      words: [{ start: 70, end: 90 }],
    });
    expect(onProgress).not.toHaveBeenCalled();

    // Cancelled before the plugin was asked: nothing is converted.
    vi.mocked(plugin.transcribe).mockClear();
    await expect(
      engine.transcribeAudioFile('/x.wav', { signal: AbortSignal.abort() }),
    ).rejects.toBeDefined();
    expect(plugin.transcribe).not.toHaveBeenCalled();
  });

  it('keeps nothing where another try cannot help, and deletes on request', async () => {
    const { plugin } = fakePlugin();
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    const failWith = (code: string) =>
      vi.mocked(plugin.transcribe).mockRejectedValueOnce(Object.assign(new Error(code), { code }));
    failWith('AUDIO_EMPTY');
    await engine.stopAndTranscribe().catch(() => undefined);
    expect(engine.keptRecordings()).toBe(0);
    failWith('OUT_OF_MEMORY');
    await engine.stopAndTranscribe().catch(() => undefined);
    await engine.dropKeptRecording();
    expect(plugin.deleteRecording).toHaveBeenCalledWith({ filePath: '/data/rec.wav' });
    expect(engine.keptRecordings()).toBe(0);
  });

  it('listens to the level only while recording', async () => {
    const { plugin, remove } = fakePlugin();
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL);
    await engine.startRecording(vi.fn());
    expect(plugin.addListener).toHaveBeenCalledWith('recordingLevel', expect.any(Function));
    expect(remove).not.toHaveBeenCalled();
    await engine.discardRecording();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(plugin.discardRecording).toHaveBeenCalled();
    expect(plugin.transcribe).not.toHaveBeenCalled();

    vi.mocked(plugin.startRecording).mockRejectedValueOnce(new Error('busy'));
    await expect(engine.startRecording(vi.fn())).rejects.toThrow('MIC_UNAVAILABLE');
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('does not warm up a missing model', async () => {
    const { plugin } = fakePlugin({
      getModelInfo: async () => ({ available: false, path: '', sizeBytes: 0 }),
    });
    expect(await new CapacitorSherpaOnnxAdapter(plugin, MODEL).isModelDownloaded()).toBe(false);
    expect(plugin.loadModel).not.toHaveBeenCalled();
  });

  it('forwards download progress of its own model only and removes the listener', async () => {
    const { plugin, remove } = fakePlugin();
    const progress: number[] = [];
    await new CapacitorSherpaOnnxAdapter(plugin, MODEL).downloadModel((p) => progress.push(p));
    expect(progress).toEqual([50, 100]);
    expect(remove).toHaveBeenCalled();
  });

  it('removes the listener when the download fails', async () => {
    const { plugin, remove } = fakePlugin({
      downloadModel: async () => {
        throw new Error('HTTP 404');
      },
    });
    await expect(
      new CapacitorSherpaOnnxAdapter(plugin, MODEL).downloadModel(() => undefined),
    ).rejects.toThrow('HTTP 404');
    expect(remove).toHaveBeenCalled();
  });

  it('records, then transcribes the recorded file', async () => {
    const { plugin } = fakePlugin();
    const engine = new CapacitorSherpaOnnxAdapter(plugin, MODEL, 4);
    await engine.startRecording();
    const result = await engine.stopAndTranscribe();
    expect(result).toEqual({ rawText: 'سلام', words: [null], durationMs: 1500 });
    expect(plugin.transcribe).toHaveBeenCalledWith({
      model: MODEL,
      filePath: '/data/rec.wav',
      threads: 4,
    });
  });

  it('passes on why a file could not be converted', async () => {
    const { plugin } = fakePlugin({
      transcribe: async () => {
        throw Object.assign(new Error('Failed to instantiate extractor'), {
          code: 'AUDIO_UNSUPPORTED',
        });
      },
    });
    await expect(
      new CapacitorSherpaOnnxAdapter(plugin, MODEL).transcribeAudioFile('content://x'),
    ).rejects.toMatchObject({ code: 'AUDIO_UNSUPPORTED' });
  });

  it('says that the microphone is not available when the start fails', async () => {
    const { plugin } = fakePlugin({
      startRecording: async () => {
        throw Object.assign(new Error('Microphone could not be initialized'), {
          code: 'MIC_UNAVAILABLE',
        });
      },
    });
    await expect(
      new CapacitorSherpaOnnxAdapter(plugin, MODEL).startRecording(),
    ).rejects.toMatchObject({ code: 'MIC_UNAVAILABLE' });
  });

  it('does not record without microphone permission', async () => {
    const { plugin } = fakePlugin({ requestPermissions: async () => ({ microphone: 'denied' }) });
    await expect(new CapacitorSherpaOnnxAdapter(plugin, MODEL).startRecording()).rejects.toThrow(
      /permission/,
    );
    expect(plugin.startRecording).not.toHaveBeenCalled();
  });
});

describe('model presets', () => {
  const requiredRoles = {
    nemo_ctc: ['model', 'tokens'],
    nemo_transducer: ['bpeVocab', 'decoder', 'encoder', 'joiner', 'tokens'],
    whisper: ['decoder', 'encoder', 'tokens'],
  };

  it.each([FA_SHENAVA_KOOCHIK, FA_SHENAVA_115M_TRANSDUCER, WHISPER_SMALL_FA])(
    '$id is complete and pinned',
    (spec) => {
      const roles = spec.files.map((f) => f.role).sort();
      expect(roles).toEqual(requiredRoles[spec.type]);
      for (const f of spec.files) {
        expect(f.url).toMatch(/^https:\/\//);
        expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(f.sizeBytes).toBeGreaterThan(0);
        expect(f.fileName).toMatch(/^[A-Za-z0-9._-]+$/);
      }
      expect(spec.id).toMatch(/^[A-Za-z0-9._-]+$/);
    },
  );
});
