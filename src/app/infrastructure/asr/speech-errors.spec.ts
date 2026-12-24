import { SpeechError } from '../../core/domain';
import { toSpeechError } from './speech-errors';

describe('toSpeechError', () => {
  const plugin = (code: string, message = 'x') => Object.assign(new Error(message), { code });

  it('follows the code of the plugin', () => {
    expect(toSpeechError(plugin('PERMISSION_DENIED'), 'TRANSCRIBE_FAILED').code).toBe('MIC_DENIED');
    expect(toSpeechError(plugin('AUDIO_EMPTY'), 'TRANSCRIBE_FAILED').code).toBe('NO_SPEECH');
    expect(toSpeechError(plugin('AUDIO_TOO_LONG'), 'TRANSCRIBE_FAILED').code).toBe(
      'AUDIO_TOO_LONG',
    );
  });

  it('finds out about missing memory, and else takes the given code with the detail', () => {
    const memory = new RangeError('Array buffer allocation failed');
    expect(toSpeechError(memory, 'AUDIO_UNSUPPORTED').code).toBe('OUT_OF_MEMORY');
    expect(toSpeechError(plugin('SOMETHING', 'boom'), 'TRANSCRIBE_FAILED').message).toBe(
      'TRANSCRIBE_FAILED: boom',
    );
    // A DOMException has a numeric code.
    expect(toSpeechError(new DOMException('bad', 'EncodingError'), 'AUDIO_UNSUPPORTED').code).toBe(
      'AUDIO_UNSUPPORTED',
    );
  });

  it('keeps an error that has its code already', () => {
    const e = new SpeechError('AUDIO_TOO_LONG');
    expect(toSpeechError(e, 'TRANSCRIBE_FAILED')).toBe(e);
  });
});
