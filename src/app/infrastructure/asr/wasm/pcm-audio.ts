/** Sample rate the sherpa-onnx models expect. */
export const ASR_SAMPLE_RATE = 16_000;
/** Same limit as the native engine. */
export const MAX_AUDIO_SECONDS = 30 * 60;

/**
 * Decodes any audio the browser understands (WAV, MP3, M4A, OGG, FLAC, WebM …) and renders it
 * as 16 kHz mono samples in [-1, 1]. Resampling and down-mixing are done by the browser.
 */
export async function decodeToPcm16k(bytes: ArrayBuffer): Promise<Float32Array> {
  const context = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(bytes);
  } finally {
    void context.close();
  }
  if (decoded.duration > MAX_AUDIO_SECONDS) {
    throw new Error(
      `Audio is ${Math.floor(decoded.duration / 60)} min long; the limit is ${MAX_AUDIO_SECONDS / 60} min`,
    );
  }
  const length = Math.max(1, Math.ceil(decoded.duration * ASR_SAMPLE_RATE));
  const offline = new OfflineAudioContext(1, length, ASR_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

export interface SplitOptions {
  readonly sampleRate?: number;
  /** Longest piece handed to the recognizer at once. */
  readonly maxSeconds?: number;
  /** How far back from the limit to look for a pause. */
  readonly searchSeconds?: number;
  /** Size of the windows whose loudness is compared. */
  readonly windowMs?: number;
}

/**
 * Splits long audio into pieces of at most `maxSeconds`, each cut in the quietest window of its
 * last `searchSeconds`, so words are rarely cut in half. Single-threaded WebAssembly handles
 * short pieces with far less memory than one 30-minute block.
 *
 * Returns copies, not views, so each piece can be transferred to the worker on its own.
 */
export function splitAtPauses(samples: Float32Array, options: SplitOptions = {}): Float32Array[] {
  const rate = options.sampleRate ?? ASR_SAMPLE_RATE;
  const max = Math.round((options.maxSeconds ?? 30) * rate);
  const search = Math.min(max, Math.round((options.searchSeconds ?? 5) * rate));
  const window = Math.max(1, Math.round(((options.windowMs ?? 20) / 1000) * rate));

  const pieces: Float32Array[] = [];
  let start = 0;
  while (samples.length - start > max) {
    const limit = start + max;
    let cut = limit;
    let quietest = Infinity;
    for (let from = limit - search; from + window <= limit; from += window) {
      let energy = 0;
      for (let i = from; i < from + window; i++) energy += samples[i] * samples[i];
      if (energy < quietest) {
        quietest = energy;
        cut = from + Math.floor(window / 2);
      }
    }
    pieces.push(samples.slice(start, cut));
    start = cut;
  }
  if (samples.length > start) pieces.push(samples.slice(start));
  return pieces;
}

export interface RecordedAudio {
  readonly bytes: ArrayBuffer;
  readonly durationMs: number;
}

export interface AudioCapture {
  stop(): Promise<RecordedAudio>;
}

/** Records the microphone with MediaRecorder; the audio is decoded when recording stops. */
export async function startMicrophoneCapture(): Promise<AudioCapture> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotAllowedError') {
      throw new Error('Microphone permission denied.', { cause: e });
    }
    throw e;
  }
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.addEventListener('dataavailable', (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  });
  const startedAt = performance.now();
  recorder.start();
  return {
    stop: () =>
      new Promise<RecordedAudio>((resolve, reject) => {
        recorder.addEventListener(
          'stop',
          () => {
            for (const track of stream.getTracks()) track.stop();
            const durationMs = Math.round(performance.now() - startedAt);
            new Blob(chunks, { type: recorder.mimeType })
              .arrayBuffer()
              .then((bytes) => resolve({ bytes, durationMs }), reject);
          },
          { once: true },
        );
        recorder.stop();
      }),
  };
}
