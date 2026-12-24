import { downmix, findSentenceEnd, splitAtPauses, startMicrophoneCapture } from './pcm-audio';

const RATE = 100; // tiny sample rate keeps the arrays small

/** Loud audio with silent gaps at the given seconds. */
function speech(seconds: number, pausesAt: readonly number[] = []): Float32Array {
  const samples = new Float32Array(seconds * RATE).fill(0.5);
  for (const at of pausesAt) samples.fill(0, at * RATE, at * RATE + 10);
  return samples;
}

const options = { sampleRate: RATE, maxSeconds: 30, searchSeconds: 5, windowMs: 100 };

describe('splitAtPauses', () => {
  it('keeps short audio in one piece', () => {
    const pieces = [...splitAtPauses(speech(12), options)];
    expect(pieces.map((p) => p.length)).toEqual([12 * RATE]);
  });

  it('returns nothing for empty audio', () => {
    expect([...splitAtPauses(new Float32Array(0), options)]).toEqual([]);
  });

  it('cuts long audio in a pause before the limit', () => {
    const pieces = [...splitAtPauses(speech(70, [27, 55]), options)];
    expect(pieces.length).toBe(3);
    // Each cut lands inside a silent gap, so the piece ends on silence.
    expect(pieces[0].length).toBeGreaterThanOrEqual(27 * RATE);
    expect(pieces[0].length).toBeLessThanOrEqual(27 * RATE + 10);
    expect(pieces[0].at(-1)).toBe(0);
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(30 * RATE);
  });

  it('prefers the long pause at the end of a sentence to a short one between words', () => {
    // A 0.2 s gap between words at 28 s, a 1 s pause after a sentence at 22 s.
    const audio = new Float32Array(60 * RATE).fill(0.5);
    audio.fill(0, 28 * RATE, 28 * RATE + 20);
    audio.fill(0, 22 * RATE, 23 * RATE);
    const [first] = [...splitAtPauses(audio, { ...options, searchSeconds: 12, minPauseMs: 300 })];
    expect(first.length).toBeGreaterThan(22 * RATE);
    expect(first.length).toBeLessThan(23 * RATE);
  });

  it('finds pauses above a noise floor, not only digital silence', () => {
    const audio = Float32Array.from({ length: 40 * RATE }, (_, i) =>
      i >= 25 * RATE && i < 26 * RATE ? 0.01 * Math.sin(i) : 0.5 * Math.sin(i / 3),
    );
    const [first] = [...splitAtPauses(audio, { ...options, searchSeconds: 12 })];
    expect(first.length).toBeGreaterThan(25 * RATE);
    expect(first.length).toBeLessThan(26 * RATE);
  });

  it('cuts at the limit when there is no pause, and loses no samples', () => {
    const audio = speech(65);
    const pieces = [...splitAtPauses(audio, options)];
    expect(pieces.every((p) => p.length <= 30 * RATE)).toBe(true);
    expect(pieces.reduce((n, p) => n + p.length, 0)).toBe(audio.length);
  });

  it('returns copies that can be transferred on their own', () => {
    const audio = speech(40);
    const pieces = [...splitAtPauses(audio, options)];
    for (const piece of pieces) expect(piece.buffer).not.toBe(audio.buffer);
  });
});

describe('findSentenceEnd', () => {
  // 12 s at 1 kHz: 600 windows of 20 ms, loud except for one silent gap at 5 s.
  const withGap = (ms: number) => new Float32Array(12_000).fill(0.5).fill(0, 5000, 5000 + ms);

  it('takes a gap of at least 250 ms as a pause and cuts in its middle', () => {
    expect(findSentenceEnd(withGap(260), { sampleRate: 1000 })).toBe(256 * 20 + 10);
  });

  it('does not take a 240 ms gap as a pause (rounded up, as on Android)', () => {
    // Without a pause the cut goes to the quietest window: the last one of the gap.
    expect(findSentenceEnd(withGap(240), { sampleRate: 1000 })).toBe(261 * 20 + 10);
  });
});

describe('downmix', () => {
  it('averages the channels into the first one, without a copy', () => {
    const left = Float32Array.of(1, 0, -1);
    const right = Float32Array.of(0, 0, 1);
    const mono = downmix({ numberOfChannels: 2, getChannelData: (c) => (c === 0 ? left : right) });
    expect([...mono]).toEqual([0.5, 0, 0]);
    expect(mono).toBe(left);
  });

  it('returns mono audio as it is, without a copy', () => {
    const only = Float32Array.of(0.1, 0.2);
    expect(downmix({ numberOfChannels: 1, getChannelData: () => only })).toBe(only);
  });
});

describe('startMicrophoneCapture', () => {
  /** A fake microphone stream and MediaRecorder, as jsdom has neither. */
  function fakeDevices(options: { startThrows?: boolean } = {}) {
    const track = { stop: vi.fn() };
    const stream = { getTracks: () => [track] };
    const listeners: Record<string, ((e: unknown) => void)[]> = {};
    const recorder = {
      state: 'inactive',
      mimeType: 'audio/webm',
      addEventListener: (type: string, l: (e: unknown) => void) => {
        (listeners[type] ??= []).push(l);
      },
      start: vi.fn(() => {
        if (options.startThrows) throw new DOMException('busy', 'NotSupportedError');
        recorder.state = 'recording';
      }),
      stop: vi.fn(() => {
        recorder.state = 'inactive';
        listeners['dataavailable']?.forEach((l) => l({ data: new Blob(['abc']) }));
        listeners['stop']?.forEach((l) => l({}));
      }),
      emit: (type: string, e: unknown) => listeners[type]?.forEach((l) => l(e)),
    };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => stream) },
    });
    vi.stubGlobal(
      'MediaRecorder',
      vi.fn(function () {
        return recorder;
      }),
    );
    return { track, recorder };
  }

  afterEach(() => vi.unstubAllGlobals());

  it('records and frees the microphone on stop', async () => {
    const { track } = fakeDevices();
    const capture = await startMicrophoneCapture();
    const { bytes, interrupted } = await capture.stop();
    expect(bytes.byteLength).toBe(3);
    expect(interrupted).toBe(false);
    expect(track.stop).toHaveBeenCalled();
  });

  it('keeps the screen on until the recording ends', async () => {
    fakeDevices();
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release }));
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    try {
      const capture = await startMicrophoneCapture();
      await Promise.resolve();
      expect(request).toHaveBeenCalledWith('screen');
      expect(release).not.toHaveBeenCalled();
      await capture.stop();
      expect(release).toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock');
    }
  });

  it('reports the level until the recording ends', async () => {
    vi.useFakeTimers();
    try {
      fakeDevices();
      const close = vi.fn(async () => undefined);
      vi.stubGlobal(
        'AudioContext',
        vi.fn(function () {
          return {
            state: 'running',
            createAnalyser: () => ({
              fftSize: 0,
              getFloatTimeDomainData: (samples: Float32Array) => samples.fill(-0.5),
            }),
            createMediaStreamSource: () => ({ connect: vi.fn() }),
            close,
          };
        }),
      );
      const onLevel = vi.fn();
      const capture = await startMicrophoneCapture(onLevel);
      vi.advanceTimersByTime(250);
      expect(onLevel.mock.calls).toEqual([[0.5], [0.5]]);
      await capture.stop();
      vi.advanceTimersByTime(1000);
      expect(onLevel).toHaveBeenCalledTimes(2);
      expect(close).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('records without a level where there is no AudioContext', async () => {
    fakeDevices();
    const capture = await startMicrophoneCapture(vi.fn());
    expect((await capture.stop()).bytes.byteLength).toBe(3);
  });

  it('frees the microphone when the recorder cannot start', async () => {
    const { track } = fakeDevices({ startThrows: true });
    await expect(startMicrophoneCapture()).rejects.toThrow('busy');
    expect(track.stop).toHaveBeenCalled();
  });

  it('frees the microphone on a recorder error and reports it on stop', async () => {
    const { track, recorder } = fakeDevices();
    const capture = await startMicrophoneCapture();
    recorder.state = 'inactive';
    recorder.emit('error', { error: new Error('device lost') });
    expect(track.stop).toHaveBeenCalled();
    await expect(capture.stop()).rejects.toThrow('device lost');
  });

  it('waits for the audio when the recorder is just ending by itself', async () => {
    const { recorder } = fakeDevices();
    const capture = await startMicrophoneCapture();
    recorder.state = 'inactive'; // The events come a moment later.
    const stopped = capture.stop();
    recorder.stop();
    expect(await stopped).toMatchObject({ interrupted: true, bytes: { byteLength: 3 } });
  });

  it('delivers what was recorded before the microphone was lost', async () => {
    const { recorder } = fakeDevices();
    const onInterrupted = vi.fn();
    const capture = await startMicrophoneCapture(undefined, onInterrupted);
    recorder.stop(); // The microphone is gone: the browser hands over the audio and stops itself.
    expect(onInterrupted).toHaveBeenCalledTimes(1);
    expect(await capture.stop()).toMatchObject({ interrupted: true, bytes: { byteLength: 3 } });
  });
});
