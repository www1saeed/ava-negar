import { MOCK_RAW_TRANSCRIPTS, MockSpeechToTextAdapter } from './mock-speech-to-text.adapter';

describe('MockSpeechToTextAdapter', () => {
  it('downloads the model with progress from 0 to 100', async () => {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0 });
    const progress: number[] = [];
    expect(await engine.isModelDownloaded()).toBe(false);
    await engine.downloadModel((p) => progress.push(p));
    expect(await engine.isModelDownloaded()).toBe(true);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(100);
  });

  it('refuses to record without a model', async () => {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0 });
    await expect(engine.startRecording()).rejects.toThrow(/not downloaded/);
  });

  it('records and returns raw transcripts in turn', async () => {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded: true });
    await engine.startRecording();
    const first = await engine.stopAndTranscribe();
    expect(first.rawText).toBe(MOCK_RAW_TRANSCRIPTS[0]);
    expect(first.durationMs).toBeGreaterThanOrEqual(0);
    await engine.startRecording();
    expect((await engine.stopAndTranscribe()).rawText).toBe(MOCK_RAW_TRANSCRIPTS[1]);
  });

  it('rejects stop without start and double start', async () => {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded: true });
    await expect(engine.stopAndTranscribe()).rejects.toThrow();
    await engine.startRecording();
    await expect(engine.startRecording()).rejects.toThrow();
  });

  it('transcribes a file', async () => {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded: true });
    expect((await engine.transcribeAudioFile('/tmp/a.wav')).rawText).toBe(MOCK_RAW_TRANSCRIPTS[0]);
  });

  it('contains the typical recognizer errors the normalizer must fix', () => {
    const all = MOCK_RAW_TRANSCRIPTS.join(' ');
    expect(all).toMatch(/ي/u);
    expect(all).toMatch(/ك/u);
    expect(all).toMatch(/[0-9]/u);
    expect(all).toMatch(/مي /u);
  });
});
