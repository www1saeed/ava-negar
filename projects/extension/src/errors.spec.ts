import { startMicrophoneCapture } from '../../../src/app/infrastructure/asr/wasm/pcm-audio';
import { startError } from './errors';

describe('startError', () => {
  it('sends a refused microphone to the setup flow, also when the capture wrapped it', async () => {
    const denied = new DOMException('Permission denied', 'NotAllowedError');
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: () => Promise.reject(denied) },
    });
    const wrapped = await startMicrophoneCapture().catch((e: unknown) => e);
    expect((wrapped as Error).cause).toBe(denied);
    expect(startError(wrapped)).toBe('microphone');
    expect(startError(denied)).toBe('microphone');
    expect(startError(new Error('decoder broke'))).toBe('failed');
  });
});
