import { APP_PREFS, AppSettings } from '../../core/settings/app-settings';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { TestBed } from '@angular/core/testing';
import type {
  AudioFilePicker,
  PickedAudioFile,
  SpeechToTextEngine,
  TranscriptionOptions,
} from '../../core/domain';
import {
  AUDIO_FILE_PICKER,
  SPEECH_TO_TEXT_ENGINE,
  TEXT_NORMALIZER,
  WORD_SUGGESTER,
} from '../../core/di/tokens';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import { SuggestionsStore } from '../suggestions/suggestions.store';
import {
  MOCK_RAW_TRANSCRIPTS,
  MockSpeechToTextAdapter,
} from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { SpokenWords } from './spoken-words';
import { PunctuationStore } from '../punctuation/punctuation.store';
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
      SpokenWords,
      { provide: SPEECH_TO_TEXT_ENGINE, useValue: engine },
      { provide: APP_PREFS, useValue: memoryStore({}) },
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
  it('keeps the audio of a dictation while its text is there, once turned on', async () => {
    const store = setup();
    const settings = TestBed.inject(AppSettings);
    await store.init();
    const release = vi.fn();
    const result = (rawText: string) => ({
      rawText,
      durationMs: 1,
      words: rawText.split(' ').map((_, i) => ({ start: i * 1000, end: i * 1000 + 100 })),
      audio: { url: 'blob:x', release },
    });
    const engine = vi.spyOn(fakes.engine, 'stopAndTranscribe');
    engine.mockImplementation(async () => {
      await fakes.engine.discardRecording();
      return result('نو شد');
    });
    // Off: not asked for, and let go if it comes anyway.
    await record(store);
    expect(engine).toHaveBeenLastCalledWith(expect.objectContaining({ keepAudio: false }));
    expect(release).toHaveBeenCalledTimes(1);
    expect(store.spokenAt({ start: 0, end: 2 })).toBeNull();
    store.clear();
    release.mockClear();

    settings.setListen(true);
    store.load('یک دو', 'یک دو');
    store.cursor = () => ({ start: 2, end: 2 });
    await record(store);
    expect(engine).toHaveBeenLastCalledWith(expect.objectContaining({ keepAudio: true }));
    const place = (word: string) => {
      const start = store.text().indexOf(word);
      return store.spokenAt({ start, end: start + word.length });
    };
    expect(place('شد')).toMatchObject({ start: 700, end: 1700 });
    expect(place('دو')).toBeNull();
    // Moved to the cursor, and back.
    const { undo } = store.cursorOffer()!.accept()!;
    expect(store.text()).toBe('یک نو شد دو');
    expect(place('شد')).toMatchObject({ start: 700 });
    expect(place('دو')).toBeNull();
    undo();
    expect(place('شد')).toMatchObject({ start: 700 });

    // Not while the microphone would hear it.
    await store.toggleRecording();
    expect(place('شد')).toBeNull();
    await store.toggleRecording();
    expect(release).not.toHaveBeenCalled();
    // Turned off while a move is offered: the audio does not come back with the text.
    store.cursor = () => ({ start: 2, end: 2 });
    settings.setListen(false);
    TestBed.tick();
    expect(release).toHaveBeenCalled();
    store.cursorOffer()!.accept();
    expect(place('شد')).toBeNull();

    // All text deleted by hand.
    settings.setListen(true);
    release.mockClear();
    await record(store);
    expect(
      store.spokenAt({ start: store.text().length - 2, end: store.text().length }),
    ).not.toBeNull();
    store.editText('');
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('adds a dictation at the end and offers the cursor, with a way back', async () => {
    const store = setup();
    store.setNegarEnabled(false);
    await store.init();
    store.load('یک دو سه', 'يك دو سه');
    store.cursor = () => ({ start: 5, end: 5 }); // Behind the second word.
    vi.spyOn(fakes.engine, 'stopAndTranscribe').mockResolvedValue({ rawText: 'نو', durationMs: 1 });
    await record(store);
    expect(store.text()).toBe('یک دو سه\nنو');

    const offer = store.cursorOffer()!;
    expect(offer).toMatchObject({ forText: store.text(), replaces: false });
    const { cursor, undo } = offer.accept()!;
    expect(store.text()).toBe('یک دو نو سه');
    expect(store.rawText()).toBe('يك دو نو سه');
    expect(cursor).toBe(8);
    expect(offer.accept()).toBeNull(); // Only once.

    expect(undo()).toBe(true);
    expect(store.text()).toBe('یک دو سه\nنو');
    expect(store.rawText()).toBe('يك دو سه\nنو');
  });

  it('goes to the place the user has tapped since', async () => {
    const store = setup();
    store.setNegarEnabled(false);
    await store.init();
    store.load('یک دو سه', 'یک دو سه');
    store.cursor = () => ({ start: 5, end: 5 });
    vi.spyOn(fakes.engine, 'stopAndTranscribe').mockResolvedValue({ rawText: 'نو', durationMs: 1 });
    await record(store);
    store.cursor = () => ({ start: 2, end: 2 });
    store.cursorOffer()!.accept();
    expect(store.text()).toBe('یک نو دو سه');
  });

  it('replaces a selection only on request', async () => {
    const store = setup();
    store.setNegarEnabled(false);
    await store.init();
    store.load('یک دو سه', 'یک دو سه');
    store.cursor = () => ({ start: 3, end: 5 });
    vi.spyOn(fakes.engine, 'stopAndTranscribe').mockResolvedValue({ rawText: 'نو', durationMs: 1 });
    await record(store);
    expect(store.text()).toBe('یک دو سه\nنو');
    const offer = store.cursorOffer()!;
    expect(offer.replaces).toBe(true);
    offer.accept();
    expect(store.text()).toBe('یک نو سه');
    expect(store.rawText()).toBe('یک دو نو سه'); // What was recognized stays for the comparison.
  });

  it('converts shared audio one after the other, once the model is there', async () => {
    const store = setup();
    const files = ['a.ogg', 'b.ogg'].map((name) => ({ uri: `content://x/${name}`, name }));
    let share: (file: PickedAudioFile) => void = () => undefined;
    fakes.picker.onShared = (listener) => (share = listener);
    store.listenForShared();
    files.forEach((file) => share(file));
    await store.transcribeShared(); // No model yet: it waits.
    expect(store.sharedFiles()).toEqual(files);
    await store.init();
    const convert = vi.spyOn(fakes.engine, 'transcribeAudioFile');
    await store.transcribeShared();
    expect(convert).toHaveBeenLastCalledWith(files[0].uri, expect.anything());
    expect(store.sharedFiles()).toEqual([files[1]]);
    store.dismissShared();
    expect(store.sharedFiles()).toEqual([]);
    expect(convert).toHaveBeenCalledTimes(1);
    expect(store.hasText()).toBe(true);
  });

  it('releases a shared file once it is text or not wanted', async () => {
    const store = setup();
    await store.init();
    const release = vi.fn();
    store.sharedFiles.set([
      { uri: 'blob:a', name: 'a', release: () => release('a') },
      { uri: 'blob:b', name: 'b', release: () => release('b') },
    ]);
    const done = store.transcribeShared();
    expect(release).not.toHaveBeenCalled();
    await done;
    expect(release.mock.calls).toEqual([['a']]);
    store.dismissShared();
    expect(release.mock.calls).toEqual([['a'], ['b']]);
  });

  it('shows added punctuation, but not in the raw text and not within a sentence', async () => {
    const store = setup();
    await store.init();
    vi.spyOn(TestBed.inject(PunctuationStore), 'punctuate').mockImplementation(
      async (text) => `${text}.`,
    );
    const engine = vi.spyOn(fakes.engine, 'stopAndTranscribe');
    engine.mockImplementation(async () => {
      await fakes.engine.discardRecording();
      return { rawText: 'هوا خوب است', durationMs: 1 };
    });
    await record(store);
    expect(store.rawText()).toBe('هوا خوب است');
    expect(store.text()).toBe('هوا خوب است.');
    engine.mockImplementation(async () => {
      await fakes.engine.discardRecording();
      return { rawText: 'امروز', durationMs: 1 };
    });
    store.cursor = () => ({ start: 3, end: 3 });
    await record(store);
    store.cursorOffer()!.accept();
    expect(store.text()).toBe('هوا امروز خوب است.');
  });

  it('starts a paragraph at a long pause, not in the text of the recognizer', async () => {
    const store = setup();
    await store.init();
    const rawText = 'او هر روز صبح به کتابخانه می رود <unk> سپس به خانه برمی گردد';
    const pause = rawText.split(' ').indexOf('<unk>');
    const words = rawText.split(' ').map((_, i) => {
      const start = i * 300 + (i >= pause ? 3000 : 0);
      return { start, end: start + 100 };
    });
    vi.spyOn(fakes.engine as SpeechToTextEngine, 'transcribeAudioFile').mockResolvedValue({
      rawText,
      words,
    });
    const convert = async () => {
      store.clear();
      store.sharedFiles.set([{ uri: 'content://x/a', name: 'a' }]);
      await store.transcribeShared();
      return store.text().split('\n');
    };
    expect(await convert()).toEqual([
      'او هر روز صبح به کتابخانه می‌رود',
      expect.stringMatching(/^… سپس به خانه برمی/u),
    ]);
    expect(store.rawText()).toBe(rawText);
    TestBed.inject(AppSettings).setParagraphs(false);
    expect(await convert()).toHaveLength(1);
  });

  describe('long audio', () => {
    /** Reports one piece, then waits: the test cancels it or lets it fail. */
    function longEngine(fail?: Error) {
      return async (options?: TranscriptionOptions): Promise<never> => {
        options!.onProgress!({ rawText: 'بخش یک', percent: 40 });
        if (fail) throw fail;
        return new Promise((_, reject) => {
          options!.signal!.addEventListener('abort', () => reject(new Error('aborted')));
        });
      };
    }

    async function withFile(fail?: Error) {
      const store = setup();
      store.setNegarEnabled(false);
      await store.init();
      store.sharedFiles.set([{ uri: 'content://x/a', name: 'a' }]);
      const engine: SpeechToTextEngine = fakes.engine;
      vi.spyOn(engine, 'transcribeAudioFile').mockImplementation((_, o) => longEngine(fail)(o));
      return store;
    }

    it('shows the text so far and keeps it when a file is cancelled', async () => {
      const store = await withFile();
      const done = store.transcribeShared();
      await vi.waitFor(() => expect(store.progress()?.percent).toBe(40));
      expect(store.cancellable()).toBe(true);
      store.cancelTranscription();
      await done;
      expect(store.text()).toBe('بخش یک');
      expect(store.error()).toBeNull();
      expect(store.progress()).toBeNull();
      expect(store.cancellable()).toBe(false);
      expect(store.recordingStatus()).toBe('idle');
    });

    it('keeps the text so far when a later piece fails, and says so', async () => {
      const store = await withFile(new Error('broken'));
      await store.transcribeShared();
      expect(store.text()).toBe('بخش یک');
      expect(store.error()).not.toBeNull();
    });

    it('adds nothing of a cancelled recording, which can be converted again', async () => {
      const store = setup();
      await store.init();
      const engine: SpeechToTextEngine = fakes.engine;
      vi.spyOn(engine, 'stopAndTranscribe').mockImplementation(longEngine());
      vi.spyOn(fakes.engine, 'keptRecordings').mockReturnValue(1);
      await store.toggleRecording();
      const done = store.toggleRecording();
      await vi.waitFor(() => expect(store.progress()).not.toBeNull());
      store.cancelTranscription();
      await done;
      expect(store.hasText()).toBe(false);
      expect(store.keptRecordings()).toBe(1);
      expect(store.error()).toBeNull();
    });
  });

  it('discards a recording without touching the text', async () => {
    const store = setup();
    await store.init();
    store.editText('سلام');
    const transcribe = vi.spyOn(fakes.engine, 'stopAndTranscribe');
    await store.toggleRecording();
    await store.discardRecording();
    expect(store.recordingStatus()).toBe('idle');
    expect(store.canRecord()).toBe(true);
    expect(store.text()).toBe('سلام');
    expect(transcribe).not.toHaveBeenCalled();
    await record(store); // The engine is free for the next one.
  });

  it('converts at once what is there when the microphone is lost', async () => {
    const store = setup();
    await store.init();
    const start = vi.spyOn(fakes.engine as SpeechToTextEngine, 'startRecording');
    await store.toggleRecording();
    start.mock.calls[0][1]!();
    await vi.waitFor(() => expect(store.recordingStatus()).toBe('idle'));
    expect(store.hasText()).toBe(true);
  });

  it('does not show a recording that broke off while it was starting', async () => {
    const store = setup();
    await store.init();
    const engine: SpeechToTextEngine = fakes.engine;
    const start = engine.startRecording.bind(engine);
    vi.spyOn(engine, 'startRecording').mockImplementation(async (onLevel, onInterrupted) => {
      await start(onLevel);
      onInterrupted!();
    });
    await store.toggleRecording();
    await vi.waitFor(() => expect(store.recordingStatus()).toBe('idle'));
    expect(store.hasText()).toBe(true);
  });

  it('offers a failed recording again until it is text', async () => {
    const store = setup();
    await store.init();
    const { engine } = fakes;
    let kept = 1;
    vi.spyOn(engine, 'keptRecordings').mockImplementation(() => kept);
    vi.spyOn(engine, 'stopAndTranscribe').mockRejectedValueOnce(new Error('OUT_OF_MEMORY'));
    const again = vi.spyOn(engine, 'transcribeKeptRecording');
    await record(store);
    expect(store.keptRecordings()).toBe(1);
    expect(store.error()).toContain('OUT_OF_MEMORY');

    again.mockRejectedValueOnce(new Error('TRANSCRIBE_FAILED'));
    await store.retryRecording();
    expect(store.keptRecordings()).toBe(1);
    expect(store.recordingStatus()).toBe('idle');

    again.mockImplementationOnce(async () => {
      kept = 0;
      return { rawText: 'سلام', durationMs: 1, interrupted: true };
    });
    await store.retryRecording();
    expect(store.text()).toBe('سلام');
    expect(store.keptRecordings()).toBe(0);
    expect(store.error()).toContain('RECORDING_CUT'); // The text is there, but not all of it.
  });

  it('reports a missing model and downloads it', async () => {
    const store = setup(false);
    await store.init();
    expect(store.modelStatus()).toBe('missing');
    expect(store.canRecord()).toBe(false);
    await store.downloadModel();
    expect(store.modelStatus()).toBe('ready');
    expect(store.downloadPercent()).toBe(100);
  });

  it('cancels a download: the model is missing again, with no error', async () => {
    const store = setup(false);
    await store.init();
    const download = store.downloadModel();
    store.cancelDownload();
    expect(store.cancellingDownload()).toBe(true);
    await download;
    expect(store.modelStatus()).toBe('missing');
    expect(store.error()).toBeNull();
    expect(store.cancellingDownload()).toBe(false);
    await store.downloadModel();
    expect(store.modelStatus()).toBe('ready');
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
    const before = [store.text(), store.rawText()];
    const undo = store.clear();
    expect(store.text()).toBe('');
    expect(store.hasText()).toBe(false);
    expect(undo()).toBe(true);
    expect([store.text(), store.rawText()]).toEqual(before);
  });

  it('does not let an undo of Clear overwrite text that came in after it', async () => {
    const store = setup();
    await store.init();
    await record(store);
    const undo = store.clear();
    await record(store);
    const after = [store.text(), store.rawText()];
    expect(undo()).toBe(false);
    expect([store.text(), store.rawText()]).toEqual(after);
    const typed = store.clear();
    store.editText('سلام');
    expect(typed()).toBe(false);
    expect(store.text()).toBe('سلام');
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
      expect(spy).toHaveBeenCalledWith(VOICE_NOTE.uri, expect.anything());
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

    it('says so when nothing was recognized, and keeps the text', async () => {
      const store = setup();
      await store.init();
      store.editText('قبلی');
      vi.spyOn(fakes.engine, 'transcribeAudioFile').mockResolvedValue({ rawText: ' ' });
      await store.transcribeFile();
      expect(store.error()).toBe('NO_SPEECH');
      expect(store.text()).toBe('قبلی');
      expect(store.modelStatus()).toBe('ready');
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

    it('blocks a second pick and the microphone while the picker is open', async () => {
      const store = setup();
      await store.init();
      let resolvePick!: (f: PickedAudioFile | null) => void;
      vi.mocked(fakes.picker.pickAudioFile).mockImplementation(
        () => new Promise((resolve) => (resolvePick = resolve)),
      );
      const startSpy = vi.spyOn(fakes.engine as SpeechToTextEngine, 'startRecording');

      const first = store.transcribeFile();
      expect(store.pendingAction()).toBe('picking');
      expect(store.canRecord()).toBe(false);
      expect(store.canTranscribeFile()).toBe(false);

      await store.transcribeFile(); // ignored
      await store.toggleRecording(); // ignored
      expect(fakes.picker.pickAudioFile).toHaveBeenCalledTimes(1);
      expect(startSpy).not.toHaveBeenCalled();

      resolvePick(null); // user cancels
      await first;
      expect(store.pendingAction()).toBeNull();
      expect(store.canRecord()).toBe(true);
    });

    it('a cancelled pick does not reset a running transcription', async () => {
      const store = setup();
      await store.init();
      let finishTranscription!: (r: { rawText: string }) => void;
      vi.spyOn(fakes.engine, 'transcribeAudioFile').mockImplementation(
        () => new Promise((resolve) => (finishTranscription = resolve)),
      );
      const running = store.transcribeFile();
      await vi.waitFor(() => expect(store.recordingStatus()).toBe('transcribing'));

      vi.mocked(fakes.picker.pickAudioFile).mockResolvedValueOnce(null);
      await store.transcribeFile(); // not allowed while transcribing
      expect(store.recordingStatus()).toBe('transcribing');
      expect(store.transcribingFile()).toBe('voice-note.m4a');

      finishTranscription({ rawText: 'سلام' });
      await running;
      expect(store.recordingStatus()).toBe('idle');
      expect(store.text()).toBe('سلام');
    });

    it('blocks the file button while the microphone is starting', async () => {
      const store = setup();
      await store.init();
      let started!: () => void;
      vi.spyOn(fakes.engine, 'startRecording').mockImplementation(
        () => new Promise<void>((resolve) => (started = resolve)),
      );
      const starting = store.toggleRecording();
      expect(store.pendingAction()).toBe('starting');
      await store.transcribeFile();
      expect(fakes.picker.pickAudioFile).not.toHaveBeenCalled();
      started();
      await starting;
      expect(store.recordingStatus()).toBe('recording');
      expect(store.pendingAction()).toBeNull();
    });
  });

  it('re-checks the active model when a download ends instead of assuming ready', async () => {
    const store = setup(false);
    await store.init();
    const engine = fakes.engine;
    // The user switched to another, still missing model while the download ran.
    vi.spyOn(engine, 'isModelDownloaded').mockResolvedValue(false);
    await store.downloadModel();
    expect(store.modelStatus()).toBe('missing');
  });

  it('does not overwrite a running download with a re-check', async () => {
    const store = setup(false);
    await store.init();
    let finish!: () => void;
    vi.spyOn(fakes.engine, 'downloadModel').mockReturnValue(
      new Promise<void>((resolve) => (finish = resolve)),
    );
    const download = store.downloadModel();
    await store.init();
    expect(store.modelStatus()).toBe('downloading');
    vi.spyOn(fakes.engine, 'isModelDownloaded').mockResolvedValue(true);
    finish();
    await download;
    expect(store.modelStatus()).toBe('ready');
  });
});

describe('TranscriberStore with word suggestions', () => {
  function setupWithSuggestions(transcript: string) {
    const engine = new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded: true });
    vi.spyOn(engine, 'stopAndTranscribe').mockResolvedValue({ rawText: transcript, durationMs: 1 });
    TestBed.configureTestingModule({
      providers: [
        TranscriberStore,
        SuggestionsStore,
        { provide: SPEECH_TO_TEXT_ENGINE, useValue: engine },
        { provide: APP_PREFS, useValue: memoryStore({}) },
        { provide: TEXT_NORMALIZER, useValue: new NegarNormalizerAdapter() },
        {
          provide: WORD_SUGGESTER,
          useValue: new NegarWordSuggesterAdapter(undefined, { contextModel: false }),
        },
        { provide: AUDIO_FILE_PICKER, useValue: { pickAudioFile: async () => null } },
      ],
    });
    return TestBed.inject(TranscriberStore);
  }

  it('shows the likely spelling and keeps the raw text', async () => {
    const store = setupWithSuggestions('این موزوع مهم است');
    await store.init();
    await record(store);
    expect(store.text()).toBe('این موضوع مهم است');
    expect(store.rawText()).toBe('این موزوع مهم است');
  });

  it('drops a pending correction when Negar is turned off meanwhile', async () => {
    const store = setupWithSuggestions('این موزوع');
    await store.init();
    const suggestions = TestBed.inject(SuggestionsStore);
    const correct = suggestions.correct.bind(suggestions);
    vi.spyOn(suggestions, 'correct').mockImplementation(async (text) => {
      const result = await correct(text);
      store.setNegarEnabled(false);
      return result;
    });
    await record(store);
    expect(store.text()).toBe('این موزوع');
  });

  it('shows <unk> as a marked gap and keeps the raw text', async () => {
    const store = setupWithSuggestions('تا سال<unk> درصد');
    await store.init();
    await record(store);
    expect(store.text()).toBe('تا سال … درصد');
    expect(store.rawText()).toBe('تا سال<unk> درصد');
    const suggestions = TestBed.inject(SuggestionsStore);
    suggestions.update(store.text(), 0);
    await new Promise((r) => setTimeout(r, 20));
    expect(suggestions.uncertainWords().map((w) => [w.start, w.kind])).toEqual([[7, 'gap']]);
  });

  it('reports the open gaps for a reload, without kept ones', async () => {
    const store = setupWithSuggestions('سال<unk> و<unk> بود');
    await store.init();
    await record(store);
    expect(store.text()).toBe('سال … و … بود');
    expect(store.openGaps()).toEqual([4, 8]);
    TestBed.inject(SuggestionsStore).keep({ start: 4, end: 5 });
    expect(store.openGaps()).toEqual([8]);
  });

  it('marks only the gaps from <unk>, not an ellipsis the recognizer wrote', async () => {
    const store = setupWithSuggestions('صبر کن… سال<unk> بود');
    await store.init();
    await record(store);
    expect(store.text()).toBe('صبر کن… سال … بود');
    const suggestions = TestBed.inject(SuggestionsStore);
    suggestions.update(store.text(), 0);
    await new Promise((r) => setTimeout(r, 20));
    expect(suggestions.uncertainWords().map((w) => [w.start, w.kind])).toEqual([[12, 'gap']]);
  });

  it('keeps the gaps of a dictation with Negar off, marked once Negar is on again', async () => {
    const store = setupWithSuggestions('تا سال<unk> درصد');
    await store.init();
    store.setNegarEnabled(false);
    const suggestions = TestBed.inject(SuggestionsStore);
    suggestions.pause();
    await record(store);
    expect(store.text()).toBe('تا سال … درصد');
    expect(suggestions.uncertainCount()).toBe(0);
    store.setNegarEnabled(true);
    suggestions.update(store.text(), 0);
    await new Promise((r) => setTimeout(r, 20));
    expect(suggestions.uncertainWords().map((w) => [w.start, w.kind])).toEqual([[7, 'gap']]);
  });

  it('leaves the recognizer output alone with Negar off', async () => {
    const store = setupWithSuggestions('این موزوع');
    await store.init();
    store.setNegarEnabled(false);
    await record(store);
    expect(store.text()).toBe('این موزوع');
  });
});
