import { OpfsSpeechModelManager } from '../../../src/app/infrastructure/asr/opfs-speech-model-manager';
import { extensionApi } from './api';
import { applyLanguage } from './i18n';
import { extensionStore, loadSettings, saveSettings } from './storage';

/** Settings: speech model (download, choose, delete), microphone permission, options. */
const api = extensionApi();
const t = applyLanguage(document);
const models = new OpfsSpeechModelManager({ prefs: extensionStore(api) });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

document.title = t.title;
for (const [id, text] of Object.entries({
  title: t.title,
  'model-title': t.model,
  'mic-title': t.mic,
  'allow-mic': t.allowMic,
  'options-title': t.options,
  'negar-label': t.negar,
  'field-label': t.fieldButton,
  'shortcut-hint': t.shortcutHint,
  'change-shortcut': t.changeShortcut,
  offline: t.offline,
})) {
  $(id).textContent = text;
}

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;
let busy = false;

async function renderModels(): Promise<void> {
  // The recorder keeps its starting choice until the dictation finishes.
  await models.restore({ retainUntilSuccessorInstalled: true });
  const list = $('models');
  const rows = await Promise.all(
    models.models.map(async (m) => ({ m, state: await models.state(m.id) })),
  );
  list.replaceChildren(
    ...rows.map(({ m, state }) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = `${m.name} · ${mb(m.sizeBytes)}`;
      const info = document.createElement('span');
      info.className = 'info';
      const active = models.activeModelId() === m.id;
      info.textContent = `${state.installed ? t.installed : t.notInstalled}${active ? ` · ${t.active}` : ''}`;
      li.append(name, info);
      const actions = document.createElement('span');
      actions.className = 'actions';
      if (!state.installed) {
        actions.append(
          button(t.download, async (b) => {
            await models.download(m.id, (p) => (b.textContent = t.downloading(Math.round(p))));
            if (!active) await models.setActiveModel(m.id);
          }),
        );
      } else {
        if (!active) actions.append(button(t.use, () => models.setActiveModel(m.id)));
        actions.append(button(t.remove, () => models.remove(m.id)));
      }
      li.append(actions);
      return li;
    }),
  );
}

function button(text: string, run: (b: HTMLButtonElement) => Promise<unknown>): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.disabled = busy;
  b.addEventListener('click', async () => {
    busy = true;
    document
      .querySelectorAll<HTMLButtonElement>('#models button')
      .forEach((x) => (x.disabled = true));
    $('model-error').textContent = '';
    try {
      await run(b);
    } catch (e) {
      $('model-error').textContent = String(e instanceof Error ? e.message : e);
    } finally {
      busy = false;
      await renderModels();
    }
  });
  return b;
}

async function micState(): Promise<void> {
  try {
    const p = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    $('mic-state').textContent =
      p.state === 'granted' ? t.micAllowed : p.state === 'denied' ? t.micDenied : '';
    p.onchange = () => void micState();
  } catch {
    // Not every browser can query the microphone permission.
  }
}

$('allow-mic').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    $('mic-state').textContent = t.micAllowed;
  } catch {
    $('mic-state').textContent = t.micDenied;
  }
});

const negar = $<HTMLInputElement>('negar');
const field = $<HTMLInputElement>('field');
void loadSettings(api).then((s) => {
  negar.checked = s.negar;
  field.checked = s.fieldButton;
});
const save = () => void saveSettings(api, { negar: negar.checked, fieldButton: field.checked });
negar.addEventListener('change', save);
field.addEventListener('change', save);

// Chrome lets an add-on open its shortcuts page; Firefox keeps it in the add-ons manager.
const change = $<HTMLButtonElement>('change-shortcut');
change.hidden = !api.offscreen;
change.addEventListener(
  'click',
  () => void api.tabs.create({ url: 'chrome://extensions/shortcuts' }),
);

void renderModels();
void micState();
