import { TestBed } from '@angular/core/testing';
import { SPEECH_TO_TEXT_ENGINE, TEXT_NORMALIZER } from '../../core/di/tokens';
import {
  MOCK_RAW_TRANSCRIPTS,
  MockSpeechToTextAdapter,
} from '../../infrastructure/asr/mock-speech-to-text.adapter';
import { NegarNormalizerAdapter } from '../../infrastructure/negar/negar-normalizer.adapter';
import { TranscriberStore } from './transcriber.store';

function setup(modelDownloaded = true) {
  TestBed.configureTestingModule({
    providers: [
      TranscriberStore,
      {
        provide: SPEECH_TO_TEXT_ENGINE,
        useValue: new MockSpeechToTextAdapter({ delayMs: 0, modelDownloaded }),
      },
      { provide: TEXT_NORMALIZER, useValue: new NegarNormalizerAdapter() },
    ],
  });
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
});
