import { extensionApi } from './api';
import { type EditableTarget, editableTarget, focusedEditable, insertText } from './insert';
import { texts } from './i18n';
import { type DictationStatus, isMessage, type ToContent } from './messages';
import { loadSettings, SETTINGS_KEY } from './storage';

/**
 * In every page: remembers the text field a dictation is for, shows a small microphone button at
 * the focused field, and inserts the recognized text. The button lives in a closed shadow root,
 * so pages cannot style or read it.
 */
const api = extensionApi();
const t = texts();
let target: EditableTarget | null = null;
let status: DictationStatus = 'idle';
let showButton = true;

const host = document.createElement('ava-negar-mic');
const root = host.attachShadow({ mode: 'closed' });
root.innerHTML = `
  <style>
    button { all: initial; position: fixed; z-index: 2147483647; width: 28px; height: 28px;
      border-radius: 50%; background: #1d4ed8; color: #fff; display: grid; place-items: center;
      cursor: pointer; box-shadow: 0 1px 4px rgb(0 0 0 / .3); }
    button[data-status="recording"] { background: #dc2626; animation: pulse 1.2s infinite; }
    button[data-status="transcribing"], button[data-status="starting"] { background: #64748b; cursor: progress; }
    button[hidden] { display: none; }
    button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
    @keyframes pulse { 50% { box-shadow: 0 0 0 6px rgb(220 38 38 / .25); } }
    .toast { all: initial; position: fixed; z-index: 2147483647; inset-inline: 16px; bottom: 16px;
      max-width: 420px; margin-inline: auto; padding: 10px 12px; border-radius: 12px;
      background: #0f172a; color: #fff; font: 14px/1.5 system-ui, sans-serif; display: block; }
    .toast p { margin: 0 0 6px; } .toast q { display: block; direction: rtl; quotes: none; }
    .toast button { position: static; width: auto; height: auto; border-radius: 8px; padding: 4px 8px;
      margin-inline-end: 6px; background: #334155; font: inherit; box-shadow: none; }
  </style>
  <button type="button" hidden>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/>
      <path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/>
    </svg>
  </button>`;
const button = root.querySelector('button')!;

function label(): string {
  return status === 'recording' ? t.stop : status === 'idle' ? t.start : t[status];
}

/** Places the button at the end corner of the field (left for right-to-left fields). */
function place(): void {
  const field = target;
  if (
    !showButton ||
    !field ||
    !field.isConnected ||
    (status === 'idle' && focusedEditable(document) !== field)
  ) {
    button.hidden = true;
    return;
  }
  const box = field.getBoundingClientRect();
  if (box.width < 60 || box.height < 16) {
    button.hidden = true;
    return;
  }
  const rtl = getComputedStyle(field).direction === 'rtl';
  const top = box.height > 40 ? box.bottom - 34 : box.top + (box.height - 28) / 2;
  button.style.top = `${Math.max(0, top)}px`;
  button.style.left = `${rtl ? box.left + 6 : box.right - 34}px`;
  button.dataset['status'] = status;
  button.setAttribute('aria-label', label());
  button.title = `${label()} (Alt+Shift+A)`;
  button.hidden = false;
}

function ensureHost(): void {
  if (!host.isConnected) (document.body ?? document.documentElement).append(host);
}

document.addEventListener(
  'focusin',
  () => {
    const field = focusedEditable(document);
    if (!field || status !== 'idle') return place();
    target = field;
    ensureHost();
    place();
    void api.runtime.sendMessage({ type: 'field-focused' }).catch(() => undefined);
  },
  true,
);
document.addEventListener('focusout', () => setTimeout(place), true);
addEventListener('scroll', place, true);
addEventListener('resize', place);

// Keep the field's focus (and its cursor) when the button is pressed.
button.addEventListener('mousedown', (e) => e.preventDefault());
button.addEventListener('click', () => toggle());

function toggle(): void {
  if (status === 'transcribing' || status === 'starting') return;
  void api.runtime.sendMessage({ type: 'toggle', source: 'page' }).catch(() => undefined);
}

function toast(message: string, text?: string, settings = false): void {
  ensureHost();
  root.querySelector('.toast')?.remove();
  const box = document.createElement('div');
  box.className = 'toast';
  box.setAttribute('role', 'status');
  const p = document.createElement('p');
  p.textContent = message;
  box.append(p);
  if (text) {
    const q = document.createElement('q');
    q.lang = 'fa';
    q.textContent = text;
    box.append(q);
    box.append(action(t.copy, () => void navigator.clipboard.writeText(text)));
  }
  if (settings)
    box.append(
      action(t.openSettings, () => void api.runtime.sendMessage({ type: 'open-options' })),
    );
  box.append(action(t.close, () => box.remove()));
  root.append(box);
  setTimeout(() => box.remove(), text ? 20000 : 8000);
}

function action(name: string, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name;
  b.addEventListener('click', run);
  return b;
}

api.runtime.onMessage.addListener((message) => {
  if (!isMessage(message)) return undefined;
  const m = message as ToContent;
  switch (m.type) {
    case 'shortcut':
      // Only the frame the user is in starts it, with its focused field (or none).
      // A focused document whose focus is in a child frame leaves it to that frame.
      if (document.hasFocus() && !isFrame(document.activeElement)) {
        const field = focusedEditable(document);
        if (field) target = field;
        else target = null;
        toggle();
      }
      break;
    case 'state':
      status = m.status;
      place();
      break;
    case 'insert':
      if (target?.isConnected && editableTarget(target) === target)
        insertText(target, m.text, m.addedEnd);
      else toast(t.noField, m.text);
      break;
    case 'failed':
      toast(
        t[m.error === 'no-model' ? 'noModel' : m.error === 'microphone' ? 'microphone' : 'failed'],
        undefined,
        m.error !== 'failed',
      );
      break;
  }
  return undefined;
});

void loadSettings(api).then((s) => {
  showButton = s.fieldButton;
  place();
});
api.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[SETTINGS_KEY]) return;
  void loadSettings(api).then((s) => {
    showButton = s.fieldButton;
    place();
  });
});

function isFrame(el: Element | null): boolean {
  return el instanceof HTMLIFrameElement || el?.tagName === 'FRAME';
}
