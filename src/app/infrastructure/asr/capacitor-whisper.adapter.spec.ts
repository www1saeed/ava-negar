import type { DownloadProgressEvent, OfflineAsrPlugin } from 'capacitor-offline-asr';
import { CapacitorWhisperAdapter, type AsrModelConfig } from './capacitor-whisper.adapter';

const MODEL: AsrModelConfig = {
  fileName: 'model.bin',
  url: 'https://example.invalid/model.bin',
  language: 'fa',
};

function fakePlugin(overrides: Partial<OfflineAsrPlugin> = {}) {
  let progressListener: ((e: DownloadProgressEvent) => void) | undefined;
  const remove = vi.fn(async () => undefined);
  const plugin = {
    checkPermissions: vi.fn(async () => ({ microphone: 'granted' as const })),
    requestPermissions: vi.fn(async () => ({ microphone: 'granted' as const })),
    getModelInfo: vi.fn(async () => ({ available: true })),
    downloadModel: vi.fn(async () => {
      progressListener?.({ percent: 50, receivedBytes: 1, totalBytes: 2 });
      return { available: true };
    }),
    importModel: vi.fn(),
    deleteModel: vi.fn(),
    startRecording: vi.fn(async () => undefined),
    stopRecording: vi.fn(async () => ({ filePath: '/data/rec.wav', durationMs: 1500 })),
    transcribe: vi.fn(async () => ({ text: '  سلام  ', elapsedMs: 10 })),
    addListener: vi.fn(async (_name: string, listener: (e: DownloadProgressEvent) => void) => {
      progressListener = listener;
      return { remove };
    }),
    removeAllListeners: vi.fn(),
    ...overrides,
  } as unknown as OfflineAsrPlugin;
  return { plugin, remove };
}

describe('CapacitorWhisperAdapter', () => {
  it('asks the plugin for the configured model', async () => {
    const { plugin } = fakePlugin();
    expect(await new CapacitorWhisperAdapter(plugin, MODEL).isModelDownloaded()).toBe(true);
    expect(plugin.getModelInfo).toHaveBeenCalledWith({ fileName: 'model.bin' });
  });

  it('forwards download progress and removes the listener', async () => {
    const { plugin, remove } = fakePlugin();
    const progress: number[] = [];
    await new CapacitorWhisperAdapter(plugin, MODEL).downloadModel((p) => progress.push(p));
    expect(progress).toEqual([50, 100]);
    expect(remove).toHaveBeenCalled();
  });

  it('records, then transcribes the recorded file in Persian', async () => {
    const { plugin } = fakePlugin();
    const engine = new CapacitorWhisperAdapter(plugin, MODEL);
    await engine.startRecording();
    const result = await engine.stopAndTranscribe();
    expect(result).toEqual({ rawText: 'سلام', durationMs: 1500 });
    expect(plugin.transcribe).toHaveBeenCalledWith({
      fileName: 'model.bin',
      filePath: '/data/rec.wav',
      language: 'fa',
    });
  });

  it('does not record without microphone permission', async () => {
    const { plugin } = fakePlugin({ requestPermissions: async () => ({ microphone: 'denied' }) });
    await expect(new CapacitorWhisperAdapter(plugin, MODEL).startRecording()).rejects.toThrow(
      /permission/,
    );
    expect(plugin.startRecording).not.toHaveBeenCalled();
  });
});
