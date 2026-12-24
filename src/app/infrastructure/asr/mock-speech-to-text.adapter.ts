import {
  DownloadCancelledError,
  type DownloadProgressCallback,
  SpeechError,
  type SpeechModelManager,
  type FileTranscriptionResult,
  type LevelCallback,
  type SpeechToTextEngine,
  type TranscriptionResult,
} from '../../core/domain';

/**
 * Raw outputs as a Persian recognizer typically produces them: Arabic ي/ك,
 * missing half-spaces, Latin digits and punctuation, double spaces.
 */
export const MOCK_RAW_TRANSCRIPTS: readonly string[] = [
  'سلام  من امروز به كتابخانه مي روم و دو كتاب جديد مي خرم',
  'اين گوشي ها خيلي بزرگ تر از قبلي ها هستند , نه ?',
  'جلسه ساعت 10 صبح شروع مي شود و ما نمي توانيم دير برسيم',
  'من خيلي خسته ام ولي اين پروژه را تا فردا تمام مي كنم',
  'قيمت اين لپ تاپ 25 درصد كمتر شده و حالا 1200 دلار است',
];

export interface MockSpeechToTextOptions {
  /** Milliseconds per simulated step; use 0 in tests. */
  readonly delayMs?: number;
  /** Start with the model already "downloaded". */
  readonly modelDownloaded?: boolean;
  /** Follow a model manager (its active model) instead of a single flag. */
  readonly models?: SpeechModelManager;
}

/** Simulated engine for the browser, the UI and tests. No audio is captured. */
export class MockSpeechToTextAdapter implements SpeechToTextEngine {
  private readonly delayMs: number;
  private modelReady: boolean;
  private readonly models?: SpeechModelManager;
  private recordingStartedAt: number | null = null;
  private levels: ReturnType<typeof setInterval> | undefined;
  private nextIndex = 0;

  constructor(options: MockSpeechToTextOptions = {}) {
    this.delayMs = options.delayMs ?? 400;
    this.modelReady = options.modelDownloaded ?? false;
    this.models = options.models;
  }

  async isModelDownloaded(): Promise<boolean> {
    return this.ready();
  }

  async downloadModel(onProgress?: DownloadProgressCallback, signal?: AbortSignal): Promise<void> {
    if (this.models) return this.models.download(this.models.activeModelId(), onProgress, signal);
    for (let percent = 0; percent <= 100; percent += 10) {
      if (signal?.aborted) throw new DownloadCancelledError();
      onProgress?.(percent);
      await this.sleep(this.delayMs / 4);
    }
    this.modelReady = true;
  }

  async startRecording(onLevel?: LevelCallback): Promise<void> {
    await this.assertModel();
    if (this.recordingStartedAt !== null) throw new Error('Recording is already running.');
    this.recordingStartedAt = Date.now();
    if (onLevel && this.delayMs > 0) {
      this.levels = setInterval(() => onLevel(0.02 + Math.random() * 0.1), 100);
    }
  }

  async discardRecording(): Promise<void> {
    clearInterval(this.levels);
    this.recordingStartedAt = null;
  }

  // The simulated recognition never fails, so there is nothing to keep.
  hasKeptRecording(): boolean {
    return false;
  }

  async transcribeKeptRecording(): Promise<TranscriptionResult> {
    throw new Error('No recording is kept.');
  }

  async dropKeptRecording(): Promise<void> {
    // Nothing is kept.
  }

  async stopAndTranscribe(): Promise<TranscriptionResult> {
    if (this.recordingStartedAt === null) throw new Error('No recording is running.');
    clearInterval(this.levels);
    const durationMs = Date.now() - this.recordingStartedAt;
    this.recordingStartedAt = null;
    await this.sleep(this.delayMs * 2);
    return { rawText: this.nextTranscript(), durationMs };
  }

  async transcribeAudioFile(filePath: string): Promise<FileTranscriptionResult> {
    await this.assertModel();
    if (!filePath) throw new Error('filePath is empty.');
    await this.sleep(this.delayMs * 2);
    return { rawText: this.nextTranscript() };
  }

  private nextTranscript(): string {
    const text = MOCK_RAW_TRANSCRIPTS[this.nextIndex % MOCK_RAW_TRANSCRIPTS.length];
    this.nextIndex++;
    return text;
  }

  private async ready(): Promise<boolean> {
    if (!this.models) return this.modelReady;
    return (await this.models.state(this.models.activeModelId())).installed;
  }

  private async assertModel(): Promise<void> {
    if (!(await this.ready()))
      throw new SpeechError('MODEL_MISSING', 'The speech model is not downloaded yet.');
  }

  private sleep(ms: number): Promise<void> {
    return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();
  }
}
