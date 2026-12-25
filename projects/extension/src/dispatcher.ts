import { ACTIVE_MODEL_KEY } from '../../../src/app/infrastructure/asr/catalog-model-manager';
import type { ExtensionApi, MessageSender } from './api';
import { loadSettings } from './storage';
import {
  type DictationError,
  type DictationState,
  type DictationStatus,
  type RecorderReply,
  type Session,
  STATE_KEY,
  type ToBackground,
  type ToContent,
  type ToRecorder,
} from './messages';

/** Where the microphone and the recognizer run: a page with DOM that the background opens. */
export interface RecorderHost {
  /** Opens the page if needed; resolves once it is ready for messages. */
  open(): Promise<void>;
  send(message: ToRecorder): Promise<RecorderReply>;
  /** Done with this dictation (Firefox closes its recorder window, Chrome keeps the page). */
  release(): Promise<void>;
  /** The page said it is ready. */
  ready(): void;
  /** Asks an open recorder page whether it records; null when there is none. */
  probe(): Promise<{ recording: boolean } | null>;
}

/**
 * The add-on's background logic: one dictation at a time. A page, the popup or the keyboard
 * shortcut starts it; the next toggle stops it, the recorder transcribes, and the text goes back
 * to the field it came from (or to the popup).
 */
export class Dispatcher {
  private status: DictationStatus = 'idle';
  private session: Session | null = null;
  /** Per tab: the frame whose text field had the focus last. */
  private readonly lastFrame = new Map<number, number>();
  /** Picks up a dictation that a previous background (before a restart) left running. */
  private restored: Promise<void> | null = null;

  constructor(
    private readonly api: ExtensionApi,
    private readonly host: RecorderHost,
  ) {}

  /** Handles a message; the returned value is the reply. */
  async handle(message: ToBackground, sender: MessageSender): Promise<unknown> {
    if (message.type !== 'recorder-ready') await this.restore();
    switch (message.type) {
      case 'recorder-ready':
        this.host.ready();
        return undefined;
      case 'field-focused':
        if (sender.tab?.id !== undefined) this.lastFrame.set(sender.tab.id, sender.frameId ?? 0);
        return undefined;
      case 'open-options':
        await this.api.runtime.openOptionsPage();
        return undefined;
      case 'insert-last':
        await this.toTab(
          message.tabId,
          { type: 'insert', text: message.text, addedEnd: message.addedEnd },
          this.lastFrame.get(message.tabId) ?? 0,
        );
        return undefined;
      case 'toggle':
        if (this.status === 'recording') return this.stop();
        // Starting or transcribing: one step at a time, no second start or early stop.
        if (this.status !== 'idle' || message.source === 'recorder') return undefined;
        return this.start({
          source: message.source,
          tabId: message.source === 'page' ? sender.tab?.id : message.tabId,
          frameId: message.source === 'page' ? sender.frameId : undefined,
        });
    }
  }

  /** The keyboard shortcut: stops a running dictation, or asks the focused frame to start one. */
  async shortcut(): Promise<void> {
    await this.restore();
    if (this.status === 'recording') {
      await this.stop();
      return;
    }
    if (this.status !== 'idle') return;
    const [tab] = await this.api.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab?.id !== undefined) await this.toTab(tab.id, { type: 'shortcut' });
  }

  /** The recorder went away (its window was closed) while recording. */
  async cancel(): Promise<void> {
    if (this.status === 'idle') return;
    const session = this.session;
    this.session = null;
    await this.setStatus('idle', session);
  }

  /**
   * The background may have been stopped and started again (Chrome ends idle service workers)
   * while a recorder page kept running: the stored state and the recorder say where things stand.
   */
  private restore(): Promise<void> {
    this.restored ??= (async () => {
      const stored = (await this.api.storage.local.get(STATE_KEY))[STATE_KEY] as
        DictationState | undefined;
      if (!stored || stored.status === 'idle') return;
      const recorder = await this.host.probe().catch(() => null);
      if (recorder?.recording) {
        this.status = 'recording';
        this.session = stored.session ?? null;
      } else {
        await this.setStatus('idle', stored.session ?? null);
      }
    })();
    return this.restored;
  }

  private async start(session: Session): Promise<void> {
    this.session = session;
    await this.setStatus('starting', session);
    let reply: RecorderReply;
    try {
      const [stored, settings] = await Promise.all([
        this.api.storage.local.get(ACTIVE_MODEL_KEY),
        loadSettings(this.api),
      ]);
      const modelId = stored[ACTIVE_MODEL_KEY];
      await this.host.open();
      reply = await this.host.send({
        type: 'recorder-start',
        modelId: typeof modelId === 'string' ? modelId : null,
        negar: settings.negar,
        punctuation: settings.punctuation,
      });
    } catch (e) {
      reply = { ok: false, error: 'failed', message: String(e) };
    }
    if (!reply.ok) await this.fail(session, reply.error);
    else await this.setStatus('recording', session);
  }

  private async stop(): Promise<void> {
    const session = this.session;
    await this.setStatus('transcribing', session);
    let reply: RecorderReply;
    try {
      reply = await this.host.send({ type: 'recorder-stop' });
    } catch (e) {
      reply = { ok: false, error: 'failed', message: String(e) };
    }
    this.session = null;
    await this.host.release().catch(() => undefined);
    if (!reply.ok) {
      await this.fail(session, reply.error);
      return;
    }
    const text = reply.text ?? '';
    await this.setStatus('idle', session, { lastText: text, lastAddedEnd: reply.addedEnd });
    if (session?.source === 'page' && session.tabId !== undefined && text) {
      await this.toTab(
        session.tabId,
        { type: 'insert', text, addedEnd: reply.addedEnd },
        session.frameId,
      );
    }
  }

  private async fail(session: Session | null, error: DictationError): Promise<void> {
    this.session = null;
    await this.host.release().catch(() => undefined);
    await this.setStatus('idle', session, { lastError: error });
    if (session?.tabId !== undefined && session.source === 'page') {
      await this.toTab(session.tabId, { type: 'failed', error }, session.frameId);
    }
    if (error === 'no-model' || error === 'microphone') {
      await this.api.runtime.openOptionsPage().catch(() => undefined);
    }
  }

  private async setStatus(
    status: DictationStatus,
    session: Session | null,
    extra: Partial<DictationState> = {},
  ): Promise<void> {
    this.status = status;
    const state: DictationState = {
      status,
      ...(status === 'idle' || !session ? {} : { session }),
      ...extra,
    };
    const stored = (await this.api.storage.local.get(STATE_KEY))[STATE_KEY] as
      DictationState | undefined;
    await this.api.storage.local.set({
      [STATE_KEY]: {
        lastText: stored?.lastText,
        lastAddedEnd: stored?.lastAddedEnd,
        ...state,
      },
    });
    if (session?.tabId !== undefined && session.source === 'page') {
      await this.toTab(session.tabId, { type: 'state', status }, session.frameId);
    }
  }

  private async toTab(tabId: number, message: ToContent, frameId?: number): Promise<void> {
    try {
      await this.api.tabs.sendMessage(
        tabId,
        message,
        frameId === undefined ? undefined : { frameId },
      );
    } catch {
      // The tab was closed or has no content script (e.g. a browser page).
    }
  }
}
