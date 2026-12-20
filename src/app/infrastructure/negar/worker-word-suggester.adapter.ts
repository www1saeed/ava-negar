import {
  type CandidatesRequest,
  SupersededError,
  type SuggestRequest,
  type WordSuggester,
  type WordSuggestion,
} from '../../core/domain';
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';

export type SuggesterCall =
  | { id: number; method: 'suggest'; text: string; request?: SuggestRequest }
  | { id: number; method: 'candidates'; text: string; request?: CandidatesRequest };

export type SuggesterReply =
  | { id: number; result: readonly WordSuggestion[] | readonly string[]; error?: undefined }
  | { id: number; error: string; result?: undefined }
  /** Not an answer: later results may differ (see WordSuggester.onImproved). */
  | { event: 'improved' };

/** The part of a Worker this adapter uses. */
export interface SuggesterWorker {
  postMessage(message: SuggesterCall): void;
  addEventListener(type: 'message', listener: (e: MessageEvent<SuggesterReply>) => void): void;
  addEventListener(type: 'error', listener: (e: Event) => void): void;
  terminate(): void;
}

/** `contextModel: false` starts a worker without Negar's context model. */
export function createWordSuggesterWorker(
  options: { contextModel?: boolean } = {},
): SuggesterWorker {
  return new Worker(new URL('./word-suggester.worker', import.meta.url), {
    type: 'module',
    name: options.contextModel === false ? 'no-context' : 'suggester',
  }) as SuggesterWorker;
}

/**
 * WordSuggester that runs Negar in a web worker, so indexing the word list and checking a long
 * transcript do not block the editor. Without workers, or when the worker cannot start, it runs
 * Negar on the main thread as before.
 *
 * The worker answers one call after the other. A background check of the whole text (`scan`) waits
 * here while the worker is busy, and a newer one replaces it: on a slow device, edits do not pile up
 * outdated checks ahead of a correction or the spellings for an opened word, which go straight on.
 */
export class WorkerWordSuggesterAdapter implements WordSuggester {
  private worker?: SuggesterWorker;
  private failed = false;
  private nextId = 0;
  private readonly calls = new Map<number, Pending>();
  /** The latest background check, waiting for the worker to be free. */
  private queued?: Pending;
  private readonly improved: (() => void)[] = [];

  constructor(
    private readonly create: () => SuggesterWorker = createWordSuggesterWorker,
    // On the main thread without the context model: decoding its 2.3 MB would block the editor.
    private readonly inline: WordSuggester = new NegarWordSuggesterAdapter(undefined, {
      contextModel: false,
    }),
  ) {}

  suggest(text: string, request?: SuggestRequest): Promise<readonly WordSuggestion[]> {
    if (!text.trim()) return Promise.resolve([]);
    return this.call({ id: 0, method: 'suggest', text, request });
  }

  candidates(word: string, request?: CandidatesRequest): Promise<readonly string[]> {
    if (!word.trim()) return Promise.resolve([]);
    return this.call({ id: 0, method: 'candidates', text: word, request });
  }

  onImproved(listener: () => void): void {
    this.improved.push(listener);
  }

  /** Ends the worker (a suggester made for a measurement). Later calls start a new one. */
  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
  }

  private call<T>(message: SuggesterCall): Promise<T> {
    const worker = this.ensureWorker();
    if (!worker) return this.runInline(message) as Promise<T>;
    const call = { ...message, id: ++this.nextId };
    return new Promise<T>((resolve, reject) => {
      const pending: Pending = { resolve: resolve as (value: unknown) => void, reject, call };
      const scan = call.method === 'suggest' && call.request?.scan;
      if (scan && this.calls.size) {
        this.queued?.reject(new SupersededError());
        this.queued = pending;
      } else {
        this.post(worker, pending);
      }
    });
  }

  private post(worker: SuggesterWorker, pending: Pending): void {
    this.calls.set(pending.call.id, pending);
    try {
      worker.postMessage(pending.call);
    } catch {
      // A request that cannot be copied to the worker (it should not happen): run it here.
      this.calls.delete(pending.call.id);
      this.runInline(pending.call).then(pending.resolve, pending.reject);
      this.sendQueued();
    }
  }

  /** The worker is free: the waiting background check goes. */
  private sendQueued(): void {
    const next = this.queued;
    if (!next || this.calls.size || !this.worker) return;
    this.queued = undefined;
    this.post(this.worker, next);
  }

  private runInline(message: SuggesterCall): Promise<unknown> {
    return message.method === 'suggest'
      ? this.inline.suggest(message.text, message.request)
      : this.inline.candidates(message.text, message.request);
  }

  private ensureWorker(): SuggesterWorker | undefined {
    if (this.failed) return undefined;
    if (this.worker) return this.worker;
    try {
      this.worker = this.create();
    } catch {
      this.failed = true;
      return undefined;
    }
    this.worker.addEventListener('message', ({ data }) => {
      if ('event' in data) {
        for (const listener of this.improved) listener();
        return;
      }
      const pending = this.calls.get(data.id);
      if (!pending) return;
      this.calls.delete(data.id);
      if (data.error !== undefined) pending.reject(new Error(data.error));
      else pending.resolve(data.result);
      this.sendQueued();
    });
    // The worker failed to load or crashed: the open calls and all later ones run here.
    this.worker.addEventListener('error', () => this.fallBack());
    return this.worker;
  }

  private fallBack(): void {
    this.failed = true;
    this.worker?.terminate();
    this.worker = undefined;
    const open = [...this.calls.values(), ...(this.queued ? [this.queued] : [])];
    this.calls.clear();
    this.queued = undefined;
    for (const { call, resolve, reject } of open) this.runInline(call).then(resolve, reject);
  }
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (e: Error) => void;
  call: SuggesterCall;
}
