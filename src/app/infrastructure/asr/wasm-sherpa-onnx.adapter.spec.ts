import { ASR_MODEL_CATALOG } from './asr-models';
import { MockSpeechModelManager } from './mock-speech-model-manager';
import { type WasmAudio, WasmSherpaOnnxAdapter } from './wasm-sherpa-onnx.adapter';
import type { SherpaWorkerClient } from './wasm/sherpa-worker-client';

const KOOCHIK = ASR_MODEL_CATALOG[0];
const SECOND = 16_000;

function setup(options: { installed?: boolean; samples?: number } = {}) {
  const models = new MockSpeechModelManager({
    delayMs: 0,
    installed: options.installed === false ? [] : [KOOCHIK.model.id],
  });
  let count = 0;
  const worker = {
    load: vi.fn(async () => undefined),
    transcribe: vi.fn(async () => `بخش ${++count}`),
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
    expect((await models.state(KOOCHIK.model.id)).installed).toBe(true);
    expect(worker.load).toHaveBeenCalledWith(KOOCHIK.spec);
  });

  it('records, decodes and transcribes on stop', async () => {
    const { engine, worker, audio, capture } = setup();
    await engine.startRecording();
    await expect(engine.startRecording()).rejects.toThrow('already running');
    const result = await engine.stopAndTranscribe();

    expect(result).toEqual({ rawText: 'بخش 1', durationMs: 4200 });
    expect(capture.stop).toHaveBeenCalled();
    expect(audio.decode).toHaveBeenCalled();
    expect(worker.load).toHaveBeenCalledWith(KOOCHIK.spec);
    await expect(engine.stopAndTranscribe()).rejects.toThrow('No recording is running');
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

  it('uses the model chosen in the settings', async () => {
    const rizeh = ASR_MODEL_CATALOG[1];
    const { engine, models, worker } = setup();
    await models.download(rizeh.model.id);
    await models.setActiveModel(rizeh.model.id);
    await engine.transcribeAudioFile('blob:x');
    expect(worker.load).toHaveBeenLastCalledWith(rizeh.spec);
  });
});
