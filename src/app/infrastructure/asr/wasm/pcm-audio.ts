import { SpeechError } from '../../../core/domain';
import { adpcmWavInfo, decodeAdpcmWav, resampleLinear } from './adpcm-wav';
import { keepScreenOn } from './screen-wake-lock';

/** Sample rate the sherpa-onnx models expect. */
export const ASR_SAMPLE_RATE = 16_000;
/**
 * Longest file the browser converts. Unlike Android (6 hours, streamed), the browser decodes a
 * whole file at once: an hour of stereo audio at 16 kHz takes about 460 MB. The channels are
 * mixed in place and the pieces for the recognizer are copied one at a time, so nothing doubles.
 */
export const MAX_AUDIO_SECONDS = 60 * 60;

/**
 * Decodes any audio the browser understands (WAV, MP3, M4A, OGG, FLAC, WebM …) into 16 kHz mono
 * samples in [-1, 1].
 *
 * The audio context runs at 16 kHz, so the browser resamples while decoding: the decoded buffer
 * never exists at 44.1/48 kHz. A 30-minute stereo file then needs about 230 MB instead of 660 MB.
 */
export async function decodeToPcm16k(bytes: ArrayBuffer): Promise<Float32Array> {
  // ADPCM WAV (old dictaphones) is decoded here: no browser can, and decodeAudioData would take
  // the buffer away (detach it) before a second attempt.
  const adpcm = adpcmWavInfo(bytes);
  if (adpcm) {
    const frames =
      adpcm.totalSamples ?? (adpcm.dataLength / adpcm.blockAlign) * adpcm.samplesPerBlock;
    checkDuration(frames / adpcm.sampleRate);
    const decoded = decodeAdpcmWav(bytes)!;
    const mono = downmix({
      numberOfChannels: decoded.channels.length,
      getChannelData: (c) => decoded.channels[c],
    });
    return resampleLinear(mono, decoded.sampleRate, ASR_SAMPLE_RATE);
  }
  const context = new AudioContext({ sampleRate: ASR_SAMPLE_RATE });
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(bytes);
  } finally {
    void context.close();
  }
  checkDuration(decoded.duration);
  return downmix(decoded);
}

function checkDuration(seconds: number): void {
  if (seconds > MAX_AUDIO_SECONDS) {
    throw new SpeechError(
      'AUDIO_TOO_LONG',
      `Audio is ${Math.floor(seconds / 60)} min long; the limit is ${MAX_AUDIO_SECONDS / 60} min`,
    );
  }
}

/**
 * Averages all channels into the first one and returns it: in place, so a long file does not need
 * a second copy (the decoded channels are not used afterwards).
 */
export function downmix(buffer: Pick<AudioBuffer, 'numberOfChannels' | 'getChannelData'>) {
  const mono = buffer.getChannelData(0);
  const count = buffer.numberOfChannels;
  if (count === 1) return mono;
  for (let c = 1; c < count; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
  }
  for (let i = 0; i < mono.length; i++) mono[i] /= count;
  return mono;
}

export interface SplitOptions {
  readonly sampleRate?: number;
  /** Longest piece handed to the recognizer at once. */
  readonly maxSeconds?: number;
  /** How far back from the limit to look for the end of a sentence. */
  readonly searchSeconds?: number;
  /** Size of the windows whose loudness is compared. */
  readonly windowMs?: number;
  /** Shortest quiet stretch that counts as a pause between sentences. */
  readonly minPauseMs?: number;
}

/**
 * Splits long audio into pieces of at most `maxSeconds` for the recognizer, each cut where a
 * sentence most likely ends: the longest clear pause in the last `searchSeconds` before the
 * limit (in Persian the verb closes the sentence and speakers pause after it). Only when there
 * is no pause of `minPauseMs`, the cut goes to the quietest window, so words are rarely cut.
 * The Android plugin splits the same way (PauseSplitter.kt).
 *
 * Yields copies, not views, so each piece can be transferred to the worker on its own; one at a
 * time, when the recognizer asks for the next, so the audio is never held twice.
 */
export function* splitAtPauses(
  samples: Float32Array,
  options: SplitOptions = {},
): Generator<Float32Array> {
  const rate = options.sampleRate ?? ASR_SAMPLE_RATE;
  const max = Math.round((options.maxSeconds ?? 28) * rate);
  let start = 0;
  while (samples.length - start > max) {
    const cut = start + findSentenceEnd(samples.subarray(start, start + max), options);
    yield samples.slice(start, cut);
    start = cut;
  }
  if (samples.length > start) yield samples.slice(start);
}

/** Where in `piece` (audio up to the limit) to cut: the middle of the best pause near its end. */
export function findSentenceEnd(piece: Float32Array, options: SplitOptions = {}): number {
  const rate = options.sampleRate ?? ASR_SAMPLE_RATE;
  const window = Math.max(1, Math.round(((options.windowMs ?? 20) / 1000) * rate));
  const search = Math.min(piece.length, Math.round((options.searchSeconds ?? 12) * rate));
  // Rounded up, as on Android: a gap counts only if it lasts at least minPauseMs.
  const minPause = Math.max(1, Math.ceil((options.minPauseMs ?? 250) / (options.windowMs ?? 20)));
  const from = piece.length - search;
  const count = Math.floor(search / window);
  if (count === 0) return piece.length;
  const energy = new Float64Array(count);
  for (let w = 0; w < count; w++) {
    let sum = 0;
    for (let i = from + w * window; i < from + (w + 1) * window; i++) sum += piece[i] * piece[i];
    energy[w] = sum / window;
  }
  // Quiet means close to the noise floor of this stretch, and well below its typical loudness.
  const sorted = Array.from(energy).sort((a, b) => a - b);
  const floor = sorted[Math.floor(count * 0.1)];
  const median = sorted[Math.floor(count / 2)];
  const quiet = Math.max(Math.min(floor * 4, median * 0.25), 1e-9);
  let best = -1;
  let bestLength = 0;
  let quietest = 0;
  for (let w = 0, run = 0; w <= count; w++) {
    if (w < count && energy[w] <= quiet) {
      run++;
      continue;
    }
    // Ties go to the later pause: longer pieces, fewer cuts.
    if (run > 0 && run >= bestLength) {
      bestLength = run;
      best = w - Math.ceil(run / 2);
    }
    run = 0;
  }
  for (let w = 1; w < count; w++) if (energy[w] <= energy[quietest]) quietest = w;
  const at = bestLength >= minPause ? best : quietest;
  return from + at * window + Math.floor(window / 2);
}

export interface RecordedAudio {
  readonly bytes: ArrayBuffer;
  readonly durationMs: number;
  /** The recorder failed on the way; the audio is what it had delivered by then. */
  readonly interrupted?: boolean;
}

export interface AudioCapture {
  stop(): Promise<RecordedAudio>;
}

/** Reports the loudness of `stream` ten times a second until the returned function is called. */
function watchLevel(stream: MediaStream, onLevel: (rms: number) => void): () => void {
  let context: AudioContext | undefined;
  let analyser: AnalyserNode;
  try {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 4096; // 85 ms at 48 kHz
    context.createMediaStreamSource(stream).connect(analyser);
  } catch {
    // Only the meter is missing; the recording works without it.
    context?.close().catch(() => undefined);
    return () => undefined;
  }
  const running = context;
  const samples = new Float32Array(analyser.fftSize);
  const timer = setInterval(() => {
    if (running.state !== 'running') {
      // Started or put to sleep by the browser: it would only deliver zeros.
      running.resume().catch(() => undefined);
      return;
    }
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const s of samples) sum += s * s;
    onLevel(Math.sqrt(sum / samples.length));
  }, 100);
  return () => {
    clearInterval(timer);
    running.close().catch(() => undefined);
  };
}

/** Records the microphone with MediaRecorder; the audio is decoded when recording stops. */
export async function startMicrophoneCapture(
  onLevel?: (rms: number) => void,
  onInterrupted?: () => void,
): Promise<AudioCapture> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotAllowedError') {
      throw new SpeechError('MIC_DENIED', 'Microphone permission denied.', { cause: e });
    }
    throw e;
  }
  let stopLevel: (() => void) | undefined;
  const letScreenSleep = keepScreenOn();
  const releaseMicrophone = () => {
    letScreenSleep();
    stopLevel?.();
    stopLevel = undefined;
    for (const track of stream.getTracks()) track.stop();
  };
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream);
    recorder.start();
  } catch (e) {
    // Never leave the microphone on when recording could not even start.
    releaseMicrophone();
    throw e;
  }
  if (onLevel) stopLevel = watchLevel(stream, onLevel);
  const chunks: Blob[] = [];
  let failure: unknown;
  recorder.addEventListener('dataavailable', (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  });
  recorder.addEventListener('error', (e) => {
    failure = (e as ErrorEvent).error;
    releaseMicrophone();
  });
  const startedAt = performance.now();
  let durationMs = 0;
  let ended = false;
  let stopping = false;
  let interrupted = false;
  // Also comes by itself, after an error or when the microphone is gone: then free it now, and
  // stop() delivers what was recorded until here.
  recorder.addEventListener('stop', () => {
    ended = true;
    durationMs = Math.round(performance.now() - startedAt);
    releaseMicrophone();
    if (stopping) return;
    interrupted = true;
    onInterrupted?.();
  });
  return {
    stop: () =>
      new Promise<RecordedAudio>((resolve, reject) => {
        const finish = () => {
          releaseMicrophone();
          if ((interrupted || failure) && !chunks.length) {
            reject(failure ?? new Error('The microphone stopped.'));
            return;
          }
          new Blob(chunks, { type: recorder.mimeType })
            .arrayBuffer()
            .then((bytes) => resolve({ bytes, durationMs, interrupted }), reject);
        };
        if (ended || failure) {
          finish();
          return;
        }
        recorder.addEventListener('stop', finish, { once: true });
        // Already stopping by itself: its last audio and the event are on their way.
        if (recorder.state === 'inactive') return;
        stopping = true;
        try {
          recorder.stop();
        } catch (e) {
          releaseMicrophone();
          reject(e);
        }
      }),
  };
}
