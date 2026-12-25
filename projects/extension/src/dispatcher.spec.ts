import type { ExtensionApi } from './api';
import { Dispatcher, type RecorderHost } from './dispatcher';
import { type RecorderReply, STATE_KEY, type ToRecorder } from './messages';

function fakes(replies: Partial<Record<ToRecorder['type'], RecorderReply>> = {}) {
  const storage: Record<string, unknown> = {};
  const sent: { tabId: number; message: unknown; frameId?: number }[] = [];
  const api = {
    runtime: { openOptionsPage: vi.fn(async () => undefined) },
    tabs: {
      query: vi.fn(async () => [{ id: 7 }]),
      sendMessage: vi.fn(
        async (tabId: number, message: unknown, options?: { frameId?: number }) => {
          sent.push({ tabId, message, frameId: options?.frameId });
        },
      ),
    },
    storage: {
      local: {
        get: async (key: string) => ({ [key]: storage[key] }),
        set: async (items: Record<string, unknown>) => void Object.assign(storage, items),
      },
    },
  } as unknown as ExtensionApi;
  const host: RecorderHost = {
    open: vi.fn(async () => undefined),
    send: vi.fn(async (m: ToRecorder): Promise<RecorderReply> => replies[m.type] ?? { ok: true }),
    release: vi.fn(async () => undefined),
    ready: vi.fn(),
    probe: vi.fn(async () => null),
  };
  return {
    api,
    host,
    sent,
    state: () => storage[STATE_KEY],
    dispatcher: new Dispatcher(api, host),
  };
}

const page = { tab: { id: 3 }, frameId: 2 };

describe('Dispatcher', () => {
  it('records from a page and inserts the text into the same frame', async () => {
    const { dispatcher, host, sent, state } = fakes({
      'recorder-stop': { ok: true, text: 'سلام' },
    });
    await dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    expect(host.send).toHaveBeenCalledWith({
      type: 'recorder-start',
      modelId: null,
      negar: true,
      punctuation: false,
    });
    expect(state()).toMatchObject({ status: 'recording' });
    await dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    expect(host.release).toHaveBeenCalled();
    expect(state()).toMatchObject({ status: 'idle', lastText: 'سلام' });
    expect(sent.at(-1)).toEqual({
      tabId: 3,
      frameId: 2,
      message: { type: 'insert', text: 'سلام' },
    });
  });

  it('keeps the popup’s text for the popup and inserts it into the last focused field on request', async () => {
    const { dispatcher, sent, state } = fakes({ 'recorder-stop': { ok: true, text: 'متن' } });
    await dispatcher.handle({ type: 'field-focused' }, { tab: { id: 5 }, frameId: 4 });
    await dispatcher.handle({ type: 'toggle', source: 'popup', tabId: 5 }, {});
    await dispatcher.handle({ type: 'toggle', source: 'popup', tabId: 5 }, {});
    expect(state()).toMatchObject({ lastText: 'متن' });
    expect(sent.some((s) => (s.message as { type: string }).type === 'insert')).toBe(false);
    await dispatcher.handle({ type: 'insert-last', tabId: 5, text: 'متن' }, {});
    expect(sent.at(-1)).toEqual({ tabId: 5, frameId: 4, message: { type: 'insert', text: 'متن' } });
  });

  it('reports a missing model to the page and opens the settings', async () => {
    const { dispatcher, api, host, sent, state } = fakes({
      'recorder-start': { ok: false, error: 'no-model', message: 'x' },
    });
    await dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    expect(state()).toMatchObject({ status: 'idle', lastError: 'no-model' });
    expect(sent.at(-1)?.message).toEqual({ type: 'failed', error: 'no-model' });
    expect(api.runtime.openOptionsPage).toHaveBeenCalled();
    // Firefox closes its recorder window again.
    expect(host.release).toHaveBeenCalled();
  });

  it('asks the focused frame on the shortcut and stops a running dictation with it', async () => {
    const { dispatcher, host, sent } = fakes();
    await dispatcher.shortcut();
    expect(sent.at(-1)).toEqual({ tabId: 7, frameId: undefined, message: { type: 'shortcut' } });
    await dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    await dispatcher.shortcut();
    expect(host.send).toHaveBeenLastCalledWith({ type: 'recorder-stop' });
  });

  it('ignores a stop from the recorder window when nothing runs, and resets when it is closed', async () => {
    const { dispatcher, host, state } = fakes();
    await dispatcher.handle({ type: 'toggle', source: 'recorder' }, {});
    expect(host.send).not.toHaveBeenCalled();
    await dispatcher.handle({ type: 'toggle', source: 'popup' }, {});
    await dispatcher.cancel();
    expect(state()).toMatchObject({ status: 'idle' });
  });

  it('ignores a second toggle while the recorder starts, so no stop comes before the start', async () => {
    const { dispatcher, host, state } = fakes();
    let finish!: () => void;
    (host.open as ReturnType<typeof vi.fn>).mockImplementation(
      () => new Promise<void>((r) => (finish = r)),
    );
    const starting = dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    await vi.waitFor(() => expect(state()).toMatchObject({ status: 'starting' }));
    await dispatcher.handle({ type: 'toggle', source: 'page' }, page);
    expect(host.send).not.toHaveBeenCalledWith({ type: 'recorder-stop' });
    finish();
    await starting;
    expect(state()).toMatchObject({ status: 'recording' });
  });

  it('finishes a dictation a restarted background finds still recording', async () => {
    const { api, host, sent } = fakes({ 'recorder-stop': { ok: true, text: 'باز' } });
    await api.storage.local.set({
      [STATE_KEY]: { status: 'recording', session: { source: 'page', tabId: 3, frameId: 2 } },
    });
    (host.probe as ReturnType<typeof vi.fn>).mockResolvedValue({ recording: true });
    const fresh = new Dispatcher(api, host);
    await fresh.handle({ type: 'toggle', source: 'page' }, page);
    expect(host.send).toHaveBeenCalledWith({ type: 'recorder-stop' });
    expect(sent.at(-1)).toEqual({ tabId: 3, frameId: 2, message: { type: 'insert', text: 'باز' } });
  });

  it('resets a stored dictation whose recorder is gone', async () => {
    const { api, host, state } = fakes();
    await api.storage.local.set({
      [STATE_KEY]: { status: 'recording', session: { source: 'popup' } },
    });
    const fresh = new Dispatcher(api, host);
    await fresh.handle({ type: 'field-focused' }, page);
    expect(state()).toMatchObject({ status: 'idle' });
  });
});
