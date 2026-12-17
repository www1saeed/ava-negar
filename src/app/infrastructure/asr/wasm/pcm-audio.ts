import { adpcmWavInfo, decodeAdpcmWav, resampleLinear } from './adpcm-wav';

/** Sample rate the sherpa-onnx models expect. */
export const ASR_SAMPLE_RATE = 16_000;
/** Same limit as the native engine. */
export const MAX_AUDIO_SECONDS = 30 * 60;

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
    throw new Error(
      `Audio is ${Math.floor(seconds / 60)} min long; the limit is ${MAX_AUDIO_SECONDS / 60} min`,
    );
  }
}

/** Averages all channels into one (in place for mono, which needs no copy). */
export function downmix(buffer: Pick<AudioBuffer, 'numberOfChannels' | 'getChannelData'>) {
  const first = buffer.getChannelData(0);
  if (buffer.numberOfChannels === 1) return first;
  const mono = new Float32Array(first.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const channel = buffer.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
  }
  for (let i = 0; i < mono.length; i++) mono[i] /= buffer.numberOfChannels;
  return mono;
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
  const releaseMicrophone = () => {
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
  const chunks: Blob[] = [];
  let failure: unknown = null;
  recorder.addEventListener('dataavailable', (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  });
  // A recorder error (e.g. the device disappears) ends the recording: free the microphone now and
  // report the error from stop().
  recorder.addEventListener('error', (e) => {
    failure = (e as ErrorEvent).error ?? new Error('Recording failed.');
    releaseMicrophone();
  });
  const startedAt = performance.now();
  return {
    stop: () =>
      new Promise<RecordedAudio>((resolve, reject) => {
        const finish = () => {
          releaseMicrophone();
          if (failure) {
            reject(failure);
            return;
          }
          const durationMs = Math.round(performance.now() - startedAt);
          new Blob(chunks, { type: recorder.mimeType })
            .arrayBuffer()
            .then((bytes) => resolve({ bytes, durationMs }), reject);
        };
        if (recorder.state === 'inactive') {
          finish();
          return;
        }
        recorder.addEventListener('stop', finish, { once: true });
        try {
          recorder.stop();
        } catch (e) {
          releaseMicrophone();
          reject(e);
        }
      }),
  };
}
