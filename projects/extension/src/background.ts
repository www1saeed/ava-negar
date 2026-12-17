import { type ExtensionApi, extensionApi } from './api';
import { Dispatcher, type RecorderHost } from './dispatcher';
import { isMessage, type RecorderReply, type ToBackground, type ToRecorder } from './messages';

const RECORDER = 'recorder.html';

/** Waits for the recorder page's "ready" message. */
class ReadySignal {
  private waiting: { promise: Promise<void>; resolve: () => void } | null = null;
  wait(): Promise<void> {
    if (!this.waiting) {
      let resolve!: () => void;
      const promise = new Promise<void>((r) => (resolve = r));
      this.waiting = { promise, resolve };
    }
    return this.waiting.promise;
  }
  ready(): void {
    this.wait();
    this.waiting!.resolve();
  }
  reset(): void {
    this.waiting = null;
  }
}

/** Asks the recorder page, if one is open, whether it records (it may outlive the background). */
async function probe(api: ExtensionApi): Promise<{ recording: boolean } | null> {
  try {
    const reply = (await Promise.race([
      api.runtime.sendMessage({ type: 'recorder-ping' }),
      new Promise((resolve) => setTimeout(() => resolve(null), 1000)),
    ])) as RecorderReply | null | undefined;
    return reply?.ok ? { recording: !!reply.recording } : null;
  } catch {
    return null; // No page listens.
  }
}

/** Chrome: the recorder is an offscreen document, kept open (the model stays loaded). */
class OffscreenHost implements RecorderHost {
  private readonly signal = new ReadySignal();
  constructor(private readonly api: ExtensionApi) {}

  async open(): Promise<void> {
    const offscreen = this.api.offscreen!;
    // A document from before a restart of this worker sent its "ready" to the old worker: ask it.
    if (await this.probe()) return;
    if (!(await offscreen.hasDocument?.())) {
      this.signal.reset();
      await offscreen.createDocument({
        url: RECORDER,
        reasons: ['USER_MEDIA', 'WORKERS'],
        justification: 'Records the microphone and recognizes Persian speech on the device.',
      });
    }
    await this.signal.wait();
  }

  send(message: ToRecorder): Promise<RecorderReply> {
    return this.api.runtime.sendMessage(message) as Promise<RecorderReply>;
  }

  async release(): Promise<void> {}

  ready(): void {
    this.signal.ready();
  }

  probe(): Promise<{ recording: boolean } | null> {
    return probe(this.api);
  }
}

/**
 * Firefox has no offscreen documents and no microphone in the background page: the recorder is a
 * small window that shows the dictation and closes after it.
 */
class WindowHost implements RecorderHost {
  private readonly signal = new ReadySignal();
  private windowId: number | undefined;
  constructor(
    private readonly api: ExtensionApi,
    onClosed: () => void,
  ) {
    api.windows?.onRemoved.addListener((id) => {
      if (id !== this.windowId) return;
      this.windowId = undefined;
      onClosed();
    });
  }

  async open(): Promise<void> {
    if (this.windowId === undefined && !(await this.probe())) {
      this.signal.reset();
      const win = await this.api.windows!.create({
        url: this.api.runtime.getURL(`${RECORDER}?window`),
        type: 'popup',
        width: 360,
        height: 240,
        focused: true,
      });
      this.windowId = win.id;
    }
    await this.signal.wait();
  }

  send(message: ToRecorder): Promise<RecorderReply> {
    return this.api.runtime.sendMessage(message) as Promise<RecorderReply>;
  }

  async release(): Promise<void> {
    const id = this.windowId;
    this.windowId = undefined;
    // After a restart of the background the id is gone: the window closes itself after a stop.
    if (id !== undefined) await this.api.windows!.remove(id);
  }

  ready(): void {
    this.signal.ready();
  }

  probe(): Promise<{ recording: boolean } | null> {
    return probe(this.api);
  }
}

const api = extensionApi();
let dispatcher: Dispatcher;
const host: RecorderHost = api.offscreen
  ? new OffscreenHost(api)
  : new WindowHost(api, () => void dispatcher.cancel());
dispatcher = new Dispatcher(api, host);

api.runtime.onMessage.addListener((message, sender, reply) => {
  // Messages for the recorder page pass through here too: not ours.
  if (
    !isMessage(message) ||
    (message.type.startsWith('recorder-') && message.type !== 'recorder-ready')
  ) {
    return undefined;
  }
  dispatcher.handle(message as ToBackground, sender).then(reply, () => reply(undefined));
  return true;
});

api.commands?.onCommand.addListener((command) => {
  if (command === 'toggle-dictation') void dispatcher.shortcut();
});
