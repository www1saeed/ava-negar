import { fillGaps } from '../../../src/app/core/domain/speech-to-text-engine';
import { NegarNormalizerAdapter } from '../../../src/app/infrastructure/negar/negar-normalizer.adapter';
import { OpfsSpeechModelManager } from '../../../src/app/infrastructure/asr/opfs-speech-model-manager';
import { WasmSherpaOnnxAdapter } from '../../../src/app/infrastructure/asr/wasm-sherpa-onnx.adapter';
import { extensionApi } from './api';
import { startError } from './errors';
import { applyLanguage } from './i18n';
import { memoryStore } from '../../../src/app/infrastructure/platform/key-value-store';
import { isMessage, type RecorderReply, type ToRecorder } from './messages';

/**
 * The recorder page: microphone, speech recognition (sherpa-onnx as WebAssembly, the model from
 * the add-on's OPFS) and Negar. In Chrome an offscreen document, in Firefox a small window.
 */
const api = extensionApi();
// Offscreen documents cannot read the add-on's storage: the choice comes with each start.
const models = new OpfsSpeechModelManager({ prefs: memoryStore({}) });
const engine = new WasmSherpaOnnxAdapter(models);
const normalizer = new NegarNormalizerAdapter();
let negar = true;
let recording = false;

async function start(
  message: Extract<ToRecorder, { type: 'recorder-start' }>,
): Promise<RecorderReply> {
  try {
    negar = message.negar;
    if (message.modelId && models.models.some((m) => m.id === message.modelId)) {
      await models.setActiveModel(message.modelId);
    }
    if (!(await engine.isModelDownloaded())) {
      return { ok: false, error: 'no-model', message: 'No speech model' };
    }
    await engine.startRecording();
    recording = true;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: startError(e), message: String(e) };
  }
}

async function stop(): Promise<RecorderReply> {
  recording = false;
  try {
    const { rawText } = await engine.stopAndTranscribe();
    const text = fillGaps(rawText);
    return { ok: true, text: negar ? normalizer.normalize(text) : text.trim() };
  } catch (e) {
    return { ok: false, error: 'failed', message: String(e) };
  }
}

api.runtime.onMessage.addListener((message, _sender, reply) => {
  if (!isMessage(message)) return undefined;
  if (message.type === 'recorder-start') {
    void start(message as Extract<ToRecorder, { type: 'recorder-start' }>).then((r) => {
      reply(r);
      showStatus(r.ok ? 'recording' : 'idle');
      if (!r.ok) closeWindow();
    });
    return true;
  }
  if (message.type === 'recorder-stop') {
    showStatus('transcribing');
    void stop().then((r) => {
      reply(r);
      closeWindow();
    });
    return true;
  }
  if (message.type === 'recorder-ping') {
    reply({ ok: true, recording });
    return undefined;
  }
  return undefined;
});

// Firefox: a window the user sees, with a button to stop.
const inWindow = new URLSearchParams(location.search).has('window');
/** The window closes itself after a dictation (the background may have lost its id). */
function closeWindow(): void {
  if (inWindow) setTimeout(() => window.close(), 300);
}
const t = applyLanguage(document);
function showStatus(status: 'idle' | 'recording' | 'transcribing'): void {
  if (!inWindow) return;
  const label = document.getElementById('status');
  if (label) label.textContent = t[status];
  const stopButton = document.getElementById('stop') as HTMLButtonElement | null;
  if (stopButton) stopButton.disabled = status !== 'recording';
}
if (inWindow) {
  document.body.hidden = false;
  const stopButton = document.getElementById('stop')!;
  stopButton.textContent = t.stop;
  stopButton.addEventListener('click', () => {
    void api.runtime.sendMessage({ type: 'toggle', source: 'recorder' });
  });
  showStatus('idle');
}

void api.runtime.sendMessage({ type: 'recorder-ready' });
