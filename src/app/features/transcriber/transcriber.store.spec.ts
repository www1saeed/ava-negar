import { TestBed } from '@angular/core/testing';
import type { AudioFilePicker, PickedAudioFile } from '../../core/domain';
import { AUDIO_FILE_PICKER, SPEECH_TO_TEXT_ENGINE, TEXT_NORMALIZER } from '../../core/di/tokens';
import {
  MOCK_RAW_TRANSCRIPTS,
  MockSpeechToTextAdapter,
} from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { TranscriberStore } from './transcriber.store';

const VOICE_NOTE: PickedAudioFile = {
  uri: 'content://media/voice-note.m4a',
  name: 'voice-note.m4a',
};

/** Fakes of the last setup() call. */
let fakes: { engine: MockSpeechToTextAdapter; picker: AudioFilePicker };

function setup(modelDownloaded = true, picked: PickedAudioFile | null = VOICE_NOTE) {
  const engine = new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded });
  const picker: AudioFilePicker = { pickAudioFile: vi.fn(async () => picked) };
  TestBed.configureTestingModule({
    providers: [
      TranscriberStore,
      { provide: SPEECH_TO_TEXT_ENGINE, useValue: engine },
      { provide: TEXT_NORMALIZER, useValue: new NegarNormalizerAdapter() },
      { provide: AUDIO_FILE_PICKER, useValue: picker },
    ],
  });
  fakes = { engine, picker };
  return TestBed.inject(TranscriberStore);
}

async function record(store: TranscriberStore) {
  await store.toggleRecording();
  expect(store.recordingStatus()).toBe('recording');
  await store.toggleRecording();
  expect(store.recordingStatus()).toBe('idle');
}

describe('TranscriberStore', () => {
  it('reports a missing model and downloads it', async () => {
    const store = setup(false);
    await store.init();
    expect(store.modelStatus()).toBe('missing');
    expect(store.canRecord()).toBe(false);
    await store.downloadModel();
    expect(store.modelStatus()).toBe('ready');
    expect(store.downloadPercent()).toBe(100);
  });

  it('shows the Negar-cleaned text and keeps the raw text', async () => {
    const store = setup();
    await store.init();
    await record(store);
    expect(store.rawText()).toBe(MOCK_RAW_TRANSCRIPTS[0]);
    expect(store.text()).toBe(new NegarNormalizerAdapter().normalize(MOCK_RAW_TRANSCRIPTS[0]));
    expect(store.diff().some((t) => t.kind === 'added')).toBe(true);
  });

  it('shows raw text when Negar is off and cleans it when switched on, keeping edits', async () => {
    const store = setup();
    await store.init();
    store.setNegarEnabled(false);
    await record(store);
    expect(store.text()).toBe(MOCK_RAW_TRANSCRIPTS[0]);
    store.text.update((t) => `${t} يك`);
    store.setNegarEnabled(true);
    expect(store.text()).toMatch(/ یک$/u);
    expect(store.text()).not.toMatch(/ي/u);
  });

  it('appends further recordings on a new line and clears everything', async () => {
    const store = setup();
    await store.init();
    await record(store);
    await record(store);
    expect(store.text().split('\n')).toHaveLength(2);
    store.clear();
    expect(store.text()).toBe('');
    expect(store.hasText()).toBe(false);
  });

  describe('transcribe from file', () => {
    it('transcribes the chosen file, cleans it and shows the file name meanwhile', async () => {
      const store = setup();
      await store.init();
      const spy = vi.spyOn(fakes.engine, 'transcribeAudioFile');
      const names: (string | null)[] = [];
      spy.mockImplementation(async () => {
        names.push(store.transcribingFile());
        expect(store.recordingStatus()).toBe('transcribing');
        return { rawText: 'سلام دوستان مي خواهم' };
      });
      await store.transcribeFile();
      expect(spy).toHaveBeenCalledWith(VOICE_NOTE.uri);
      expect(names).toEqual(['voice-note.m4a']);
      expect(store.text()).toBe('سلام دوستان می‌خواهم');
      expect(store.transcribingFile()).toBeNull();
      expect(store.recordingStatus()).toBe('idle');
    });

    it('does nothing when the picker is cancelled', async () => {
      const store = setup(true, null);
      await store.init();
      const spy = vi.spyOn(fakes.engine, 'transcribeAudioFile');
      await store.transcribeFile();
      expect(spy).not.toHaveBeenCalled();
      expect(store.text()).toBe('');
      expect(store.error()).toBeNull();
    });

    it('shows decoder errors without breaking the model state', async () => {
      const store = setup();
      await store.init();
      vi.spyOn(fakes.engine, 'transcribeAudioFile').mockRejectedValue(
        new Error('Audio is 45 min long; the limit is 30 min'),
      );
      await store.transcribeFile();
      expect(store.error()).toContain('30 min');
      expect(store.modelStatus()).toBe('ready');
      expect(store.recordingStatus()).toBe('idle');
    });

    it('is not available without a model or while recording', async () => {
      const missing = setup(false);
      await missing.init();
      expect(missing.canTranscribeFile()).toBe(false);
      await missing.transcribeFile();
      expect(fakes.picker.pickAudioFile).not.toHaveBeenCalled();

      TestBed.resetTestingModule();
      const recording = setup();
      await recording.init();
      await recording.toggleRecording();
      expect(recording.canTranscribeFile()).toBe(false);
    });
  });
});
