import { extensionApi } from './api';
import { applyLanguage } from './i18n';
import { type DictationState, STATE_KEY } from './messages';

/** The toolbar popup: start and stop a dictation, then insert or copy the text. */
const api = extensionApi();
const t = applyLanguage(document);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const mic = $<HTMLButtonElement>('mic');
const status = $('status');
const result = $<HTMLTextAreaElement>('result');
const insert = $<HTMLButtonElement>('insert');
const copy = $<HTMLButtonElement>('copy');
$('settings').textContent = t.settings;
$('shortcut').textContent = t.shortcut;
insert.textContent = t.insert;
copy.textContent = t.copy;

let tabId: number | undefined;
/** The dictated text, while its last mark is not the speaker's. */
let addedEndOf: string | undefined;
void api.tabs.query({ active: true, currentWindow: true }).then(([tab]) => (tabId = tab?.id));

function show(state: DictationState): void {
  const recording = state.status === 'recording';
  mic.textContent = recording ? t.stop : t.start;
  mic.dataset['status'] = state.status;
  mic.disabled = state.status === 'transcribing' || state.status === 'starting';
  status.textContent =
    state.lastError && state.status === 'idle'
      ? t[
          state.lastError === 'no-model'
            ? 'noModel'
            : state.lastError === 'microphone'
              ? 'microphone'
              : 'failed'
        ]
      : t[state.status];
  result.value = state.lastText ?? '';
  addedEndOf = state.lastAddedEnd ? result.value : undefined;
  insert.disabled = copy.disabled = !result.value;
}

async function refresh(): Promise<void> {
  const state = (await api.storage.local.get(STATE_KEY))[STATE_KEY] as DictationState | undefined;
  show(state ?? { status: 'idle' });
}

mic.addEventListener('click', () => {
  void api.runtime.sendMessage({ type: 'toggle', source: 'popup', tabId });
});
insert.addEventListener('click', async () => {
  if (tabId === undefined || !result.value) return;
  await api.runtime.sendMessage({
    type: 'insert-last',
    tabId,
    text: result.value,
    addedEnd: result.value === addedEndOf,
  });
  window.close();
});
copy.addEventListener('click', async () => {
  await navigator.clipboard.writeText(result.value);
  copy.textContent = t.copied;
  setTimeout(() => (copy.textContent = t.copy), 1500);
});
$('settings').addEventListener('click', () => void api.runtime.openOptionsPage());
api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STATE_KEY]) void refresh();
});
void refresh();
