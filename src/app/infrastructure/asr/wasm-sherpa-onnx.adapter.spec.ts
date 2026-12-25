import type { RecognizedPiece } from './wasm/sherpa-worker-client';
import { memoryStore } from '../platform/key-value-store';
import { ASR_MODEL_CATALOG, RETIRED_ASR_MODELS } from './asr-models';
import { ACTIVE_MODEL_KEY } from './catalog-model-manager';
import { MockSpeechModelManager } from './mock-speech-model-manager';
import { type WasmAudio, WasmSherpaOnnxAdapter } from './wasm-sherpa-onnx.adapter';
import type { SherpaWorkerClient } from './wasm/sherpa-worker-client';

const DEFAULT = ASR_MODEL_CATALOG[0];
const SECOND = 16_000;
/** Without hotwords the engine loads the model without its optional vocabulary. */
const PLAIN = { ...DEFAULT.spec, files: DEFAULT.spec.files.filter((f) => f.role !== 'bpeVocab') };

function setup(options: { installed?: boolean; samples?: number } = {}) {
  const models = new MockSpeechModelManager({
    delayMs: 0,
    installed: options.installed === false ? [] : [DEFAULT.model.id],
  });
  let count = 0;
  const worker = {
    load: vi.fn(async () => undefined),
    transcribe: vi.fn(async (): Promise<RecognizedPiece> => ({ text: `بخش ${++count}` })),
  };
  const capture = {
    stop: vi.fn(async () => ({ bytes: new ArrayBuffer(8), durationMs: 4200 })),
  };
  const audio: WasmAudio = {
    decode: vi.fn(async () => new Float32Array(options.samples ?? 5 * SECOND).fill(0.3)),
    startCapture: vi.fn(async () => capture),
    read: vi.fn(async () => new ArrayBuffer(8)),
  };
  const engine = new WasmSherpaOnnxAdapter(models, worker as unknown as SherpaWorkerClient, audio);
  return { engine, models, worker, audio, capture };
}

describe('WasmSherpaOnnxAdapter', () => {
  it('follows the model storage and warms the model up once it is there', async () => {
    const { engine, models, worker } = setup({ installed: false });
    expect(await engine.isModelDownloaded()).toBe(false);
    expect(worker.load).not.toHaveBeenCalled();

    await engine.downloadModel();
    expect((await models.state(DEFAULT.model.id)).installed).toBe(true);
    expect(worker.load).toHaveBeenCalledWith(PLAIN);
  });

  it('throws a discarded recording away and can record again', async () => {
    const { engine, worker, capture } = setup();
    await engine.startRecording();
    capture.stop.mockRejectedValueOnce(new Error('device lost'));
    await engine.discardRecording();
    expect(capture.stop).toHaveBeenCalled();
    expect(worker.transcribe).not.toHaveBeenCalled();
    await engine.startRecording();
    await engine.discardRecording();
    await engine.discardRecording(); // Nothing is running: nothing happens.
    expect(capture.stop).toHaveBeenCalledTimes(2);
  });

  it('keeps a recording that failed until it is text, over further recordings', async () => {
    const { engine, worker, audio } = setup();
    const take = async () => {
      await engine.startRecording();
      return engine.stopAndTranscribe();
    };
    worker.transcribe.mockRejectedValueOnce(new Error('memory allocation of 9 bytes failed'));
    await expect(take()).rejects.toMatchObject({ code: 'OUT_OF_MEMORY' });
    expect(engine.keptRecordings()).toBe(1);

    await take(); // The next one works and does not replace it.
    expect(engine.keptRecordings()).toBe(1);

    // As decodeAudioData does: the buffer it gets is gone afterwards.
    vi.mocked(audio.decode).mockImplementation(async (bytes) => {
      expect(bytes.byteLength).toBe(8);
      structuredClone(bytes, { transfer: [bytes] });
      return new Float32Array(SECOND).fill(0.3);
    });
    worker.transcribe.mockRejectedValueOnce(new Error('again'));
    await expect(engine.transcribeKeptRecording()).rejects.toThrow('again');
    expect(await engine.transcribeKeptRecording()).toMatchObject({ durationMs: 4200 });
    expect(engine.keptRecordings()).toBe(0);
  });

  it('keeps every recording that failed and tries the oldest first', async () => {
    const { engine, worker, capture, audio } = setup();
    for (const size of [1, 2]) {
      capture.stop.mockResolvedValueOnce({ bytes: new ArrayBuffer(size), durationMs: size });
      worker.transcribe.mockRejectedValueOnce(new Error('broken'));
      await engine.startRecording();
      await engine.stopAndTranscribe().catch(() => undefined);
    }
    expect(engine.keptRecordings()).toBe(2);
    vi.mocked(audio.decode).mockClear();
    expect((await engine.transcribeKeptRecording()).durationMs).toBe(1);
    expect((await engine.transcribeKeptRecording()).durationMs).toBe(2);
    expect(engine.keptRecordings()).toBe(0);
  });

  it('reports each piece but the last, and stops after the current one', async () => {
    const { engine, worker } = setup({ samples: 80 * SECOND });
    const seen: (number | null)[] = [];
    const abort = new AbortController();
    const onProgress = ({ percent }: { percent: number | null }) => void seen.push(percent);
    await engine.transcribeAudioFile('long.wav', { onProgress, signal: abort.signal });
    const pieces = worker.transcribe.mock.calls.length;
    expect(seen).toHaveLength(pieces - 1);
    expect(seen.at(-1)).toBeLessThan(100);

    worker.transcribe.mockImplementation(async () => {
      abort.abort();
      return { text: 'text' };
    });
    await expect(
      engine.transcribeAudioFile('long.wav', { onProgress, signal: abort.signal }),
    ).rejects.toBeDefined();
    expect(worker.transcribe).toHaveBeenCalledTimes(pieces + 1);
    expect(seen).toHaveLength(pieces); // With the piece that was running.
  });

  it('times the words from the start of the audio, over all pieces', async () => {
    const { engine, worker } = setup({ samples: 40 * SECOND });
    worker.transcribe.mockImplementation(async () => ({
      text: 'یک دو',
      tokens: [' یک', ' د', 'و'],
      times: [100, 500, 600],
    }));
    const { words } = await engine.transcribeAudioFile('long.wav');
    const [first] = worker.transcribe.mock.calls[0] as unknown as [Float32Array];
    const cut = first.length / 16;
    expect(words).toEqual([
      { start: 100, end: 100 },
      { start: 500, end: 600 },
      { start: Math.round(cut + 100), end: Math.round(cut + 100) },
      { start: Math.round(cut + 500), end: Math.round(cut + 600) },
    ]);
    // One piece without times: the others keep theirs.
    worker.transcribe.mockResolvedValueOnce({ text: 'سه' });
    expect((await engine.transcribeAudioFile('long.wav')).words).toEqual([
      null,
      ...words!.slice(2),
    ]);
  });

  it('hands quiet speech to the recognizer at a higher level', async () => {
    const { engine, worker, audio } = setup();
    vi.mocked(audio.decode).mockResolvedValue(
      Float32Array.from({ length: SECOND }, (_, i) => (i < SECOND / 4 ? 0.01 : 0)),
    );
    await engine.transcribeAudioFile('quiet.wav');
    const [piece] = worker.transcribe.mock.calls[0] as unknown as [Float32Array];
    expect(piece[0]).toBeCloseTo(0.1);
  });

  it('forgets a kept recording on request', async () => {
    const { engine, worker } = setup();
    worker.transcribe.mockRejectedValueOnce(new Error('broken'));
    await engine.startRecording();
    await engine.stopAndTranscribe().catch(() => undefined);
    await engine.dropKeptRecording();
    expect(engine.keptRecordings()).toBe(0);
    await expect(engine.transcribeKeptRecording()).rejects.toThrow('No recording');
  });

  it('loads the successor when another page deleted the stand-in meanwhile', async () => {
    const [retired] = RETIRED_ASR_MODELS;
    const models = new MockSpeechModelManager({ delayMs: 0, installed: [retired.model.id] });
    await models.restore();
    expect(models.engineModelId()).toBe(retired.model.id);
    // Another page (the add-on's options) installs the successor and deletes the stand-in.
    const files = (models as unknown as { installed: Set<string> }).installed;
    files.add(DEFAULT.model.id);
    files.delete(retired.model.id);
    const worker = {
      load: vi.fn(async (spec: { id: string }) => {
        if (spec.id === retired.model.id) throw new Error('file not found');
      }),
      transcribe: vi.fn(async () => ({ text: 'متن' })),
    };
    const audio: WasmAudio = {
      decode: vi.fn(async () => new Float32Array(SECOND).fill(0.3)),
      startCapture: vi.fn(),
      read: vi.fn(async () => new ArrayBuffer(8)),
    };
    const engine = new WasmSherpaOnnxAdapter(
      models,
      worker as unknown as SherpaWorkerClient,
      audio,
    );
    expect(await engine.transcribeAudioFile('blob:x')).toEqual({ rawText: 'متن', words: [null] });
    expect(worker.load).toHaveBeenLastCalledWith(PLAIN);
    expect(models.engineModelId()).toBe(DEFAULT.model.id);
  });

  it('gives the audio as WAV only when asked', async () => {
    const { engine, worker } = setup();
    // Whisper gives no word times: nothing could be found in the audio.
    const keepAudio = true;
    expect((await engine.transcribeAudioFile('blob:x', { keepAudio })).audio).toBeUndefined();
    worker.transcribe.mockResolvedValue({ text: 'متن', tokens: [' متن'], times: [10] });
    expect((await engine.transcribeAudioFile('blob:x')).audio).toBeUndefined();
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:heard');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    const { audio } = await engine.transcribeAudioFile('blob:x', { keepAudio });
    expect(audio?.url).toBe('blob:heard');
    const wav = create.mock.calls[0][0] as Blob;
    const view = new DataView(await wav.arrayBuffer());
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(40, true)).toBe(wav.size - 44);
    audio!.release();
    expect(revoke).toHaveBeenCalledWith('blob:heard');
    vi.restoreAllMocks();
  });

  it('a recording started with the stand-in ends with the successor once it was deleted', async () => {
    const [retired] = RETIRED_ASR_MODELS;
    const models = new MockSpeechModelManager({ delayMs: 0, installed: [retired.model.id] });
    await models.restore();
    const files = (models as unknown as { installed: Set<string> }).installed;
    const worker = {
      load: vi.fn(async (spec: { id: string }) => {
        if (!files.has(spec.id)) throw new Error('file not found');
      }),
      transcribe: vi.fn(async () => ({ text: 'متن' })),
    };
    const capture = { stop: vi.fn(async () => ({ bytes: new ArrayBuffer(8), durationMs: 900 })) };
    const audio: WasmAudio = {
      decode: vi.fn(async () => new Float32Array(SECOND).fill(0.3)),
      startCapture: vi.fn(async () => capture),
      read: vi.fn(async () => new ArrayBuffer(8)),
    };
    const engine = new WasmSherpaOnnxAdapter(
      models,
      worker as unknown as SherpaWorkerClient,
      audio,
    );
    await engine.startRecording();
    // Meanwhile another page (the add-on's options) installs the successor and deletes the stand-in.
    files.add(DEFAULT.model.id);
    files.delete(retired.model.id);
    expect((await engine.stopAndTranscribe()).rawText).toBe('متن');
    expect(worker.load).toHaveBeenLastCalledWith(PLAIN);
  });

  it('retries a failed stand-in load when the same manager installs the successor', async () => {
    const { engine, models, worker } = setup({ installed: false });
    const [retired] = RETIRED_ASR_MODELS;
    await models.download(retired.model.id);
    await models.restore();
    expect(models.engineModelId()).toBe(retired.model.id);
    worker.load.mockImplementationOnce(async () => {
      await models.download(DEFAULT.model.id);
      throw new Error('stand-in removed while loading');
    });

    await engine.startRecording();
    expect((await engine.stopAndTranscribe()).rawText).toBeTruthy();
    expect(worker.load).toHaveBeenLastCalledWith(PLAIN);
  });

  it('recognizes with a replaced model on the device until its successor is installed', async () => {
    const [retired] = RETIRED_ASR_MODELS;
    const prefs = memoryStore();
    await prefs.set(ACTIVE_MODEL_KEY, retired.model.id);
    const models = new MockSpeechModelManager({
      delayMs: 0,
      installed: [retired.model.id],
      prefs,
    });
    await models.restore();
    const worker = {
      load: vi.fn(async () => undefined),
      transcribe: vi.fn(async () => ({ text: 'x' })),
    };
    const audio: WasmAudio = {
      decode: vi.fn(async () => new Float32Array(SECOND).fill(0.3)),
      startCapture: vi.fn(),
      read: vi.fn(async () => new ArrayBuffer(8)),
    };
    const engine = new WasmSherpaOnnxAdapter(
      models,
      worker as unknown as SherpaWorkerClient,
      audio,
    );
    const plain = (spec: typeof DEFAULT.spec) => ({
      ...spec,
      files: spec.files.filter((f) => f.role !== 'bpeVocab'),
    });

    expect(models.activeModelId()).toBe(DEFAULT.model.id);
    expect(await engine.isModelDownloaded()).toBe(true);
    await engine.transcribeAudioFile('blob:x');
    expect(worker.load).toHaveBeenLastCalledWith(plain(retired.spec));

    await models.download(DEFAULT.model.id);
    await engine.transcribeAudioFile('blob:x');
    expect(worker.load).toHaveBeenLastCalledWith(PLAIN);
  });

  it('records, decodes and transcribes on stop', async () => {
    const { engine, worker, audio, capture } = setup();
    await engine.startRecording();
    await expect(engine.startRecording()).rejects.toThrow('already running');
    const result = await engine.stopAndTranscribe();

    expect(result).toMatchObject({ rawText: 'بخش 1', durationMs: 4200 });
    expect(capture.stop).toHaveBeenCalled();
    expect(audio.decode).toHaveBeenCalled();
    expect(worker.load).toHaveBeenCalledWith(PLAIN);
    await expect(engine.stopAndTranscribe()).rejects.toThrow('No recording is running');
  });

  it('decodes at once without a missing vocabulary and uses hotwords once it has arrived', async () => {
    const { engine, models, worker } = setup();
    await models.setHotwords('طواف');
    const has = vi.spyOn(models, 'hasOptionalFiles').mockResolvedValue(false);
    let finish!: () => void;
    const complete = vi
      .spyOn(models, 'completeOptionalFiles')
      .mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));

    // The fetch hangs (offline, stalled request): recognition does not wait for it.
    expect((await engine.transcribeAudioFile('blob:x')).rawText).toBe('بخش 1');
    expect(worker.load).toHaveBeenLastCalledWith(PLAIN);
    await engine.transcribeAudioFile('blob:x');
    expect(complete).toHaveBeenCalledTimes(1); // one fetch at a time

    finish();
    has.mockResolvedValue(true);
    await engine.transcribeAudioFile('blob:x');
    expect(worker.load).toHaveBeenLastCalledWith({
      ...DEFAULT.spec,
      hotwords: ['طواف'],
      hotwordsScore: 4,
    });
  });

  it('retries a failed vocabulary fetch on the next transcription', async () => {
    const { engine, models } = setup();
    await models.setHotwords('طواف');
    vi.spyOn(models, 'hasOptionalFiles').mockResolvedValue(false);
    const complete = vi.spyOn(models, 'completeOptionalFiles').mockRejectedValue(new Error('x'));
    await engine.transcribeAudioFile('blob:x');
    await Promise.resolve();
    await engine.transcribeAudioFile('blob:x');
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('transcribes long audio piece by piece and joins the text', async () => {
    const { engine, worker } = setup({ samples: 75 * SECOND });
    const { rawText } = await engine.transcribeAudioFile('blob:http://localhost/x');
    expect(worker.transcribe).toHaveBeenCalledTimes(3);
    expect(rawText).toBe('بخش 1 بخش 2 بخش 3');
  });

  it('refuses to record or transcribe without the model', async () => {
    const { engine, audio } = setup({ installed: false });
    await expect(engine.startRecording()).rejects.toThrow('not downloaded');
    await expect(engine.transcribeAudioFile('blob:x')).rejects.toThrow('not downloaded');
    expect(audio.startCapture).not.toHaveBeenCalled();
  });

  it('says which step failed', async () => {
    const { engine, audio, worker, capture } = setup();
    vi.mocked(audio.decode).mockRejectedValueOnce(new DOMException('bad', 'EncodingError'));
    await expect(engine.transcribeAudioFile('blob:x')).rejects.toMatchObject({
      code: 'AUDIO_UNSUPPORTED',
    });
    // A recording is kept and offered again, so it must not ask to record once more.
    vi.mocked(audio.decode).mockRejectedValueOnce(new DOMException('bad', 'EncodingError'));
    await engine.startRecording();
    await expect(engine.stopAndTranscribe()).rejects.toMatchObject({ code: 'TRANSCRIBE_FAILED' });
    capture.stop.mockResolvedValueOnce({ bytes: new ArrayBuffer(0), durationMs: 10 });
    await engine.startRecording();
    await expect(engine.stopAndTranscribe()).rejects.toMatchObject({ code: 'NO_SPEECH' });
    worker.transcribe.mockRejectedValueOnce(new Error('abort'));
    await expect(engine.transcribeAudioFile('blob:x')).rejects.toMatchObject({
      code: 'TRANSCRIBE_FAILED',
    });
    vi.mocked(audio.startCapture).mockRejectedValueOnce(new DOMException('', 'NotFoundError'));
    await expect(engine.startRecording()).rejects.toMatchObject({ code: 'MIC_UNAVAILABLE' });
  });

  it('uses the model chosen in the settings', async () => {
    const other = ASR_MODEL_CATALOG[1];
    const { engine, models, worker } = setup();
    await models.download(other.model.id);
    await models.setActiveModel(other.model.id);
    await engine.transcribeAudioFile('blob:x');
    expect(worker.load).toHaveBeenLastCalledWith(other.spec);
  });
});
