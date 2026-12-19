import type {
  CandidatesRequest,
  SuggestRequest,
  WordSuggester,
  WordSuggestion,
} from '../../core/domain';
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';

export type SuggesterCall =
  | { id: number; method: 'suggest'; text: string; request?: SuggestRequest }
  | { id: number; method: 'candidates'; text: string; request?: CandidatesRequest };

export type SuggesterReply =
  | { id: number; result: readonly WordSuggestion[] | readonly string[]; error?: undefined }
  | { id: number; error: string; result?: undefined };

/** The part of a Worker this adapter uses. */
export interface SuggesterWorker {
  postMessage(message: SuggesterCall): void;
  addEventListener(type: 'message', listener: (e: MessageEvent<SuggesterReply>) => void): void;
  addEventListener(type: 'error', listener: (e: Event) => void): void;
  terminate(): void;
}

export function createWordSuggesterWorker(): SuggesterWorker {
  return new Worker(new URL('./word-suggester.worker', import.meta.url), {
    type: 'module',
  }) as SuggesterWorker;
}

/**
 * WordSuggester that runs Negar in a web worker, so indexing the word list and checking a long
 * transcript do not block the editor. Without workers, or when the worker cannot start, it runs
 * Negar on the main thread as before.
 */
export class WorkerWordSuggesterAdapter implements WordSuggester {
  private worker?: SuggesterWorker;
  private failed = false;
  private nextId = 0;
  private readonly calls = new Map<
    number,
    { resolve: (value: never) => void; reject: (e: Error) => void; call: SuggesterCall }
  >();

  constructor(
    private readonly create: () => SuggesterWorker = createWordSuggesterWorker,
    private readonly inline: WordSuggester = new NegarWordSuggesterAdapter(),
  ) {}

  suggest(text: string, request?: SuggestRequest): Promise<readonly WordSuggestion[]> {
    if (!text.trim()) return Promise.resolve([]);
    return this.call({ id: 0, method: 'suggest', text, request });
  }

  candidates(word: string, request?: CandidatesRequest): Promise<readonly string[]> {
    if (!word.trim()) return Promise.resolve([]);
    return this.call({ id: 0, method: 'candidates', text: word, request });
  }

  private call<T>(message: SuggesterCall): Promise<T> {
    const worker = this.ensureWorker();
    if (!worker) return this.runInline(message) as Promise<T>;
    const id = ++this.nextId;
    const call = { ...message, id };
    return new Promise<T>((resolve, reject) => {
      this.calls.set(id, { resolve: resolve as (value: never) => void, reject, call });
      try {
        worker.postMessage(call);
      } catch {
        // A request that cannot be copied to the worker (it should not happen): run it here.
        this.calls.delete(id);
        this.runInline(call).then(resolve as (v: unknown) => void, reject);
      }
    });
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
      const pending = this.calls.get(data.id);
      if (!pending) return;
      this.calls.delete(data.id);
      if (data.error !== undefined) pending.reject(new Error(data.error));
      else pending.resolve(data.result as never);
    });
    // The worker failed to load or crashed: the open calls and all later ones run here.
    this.worker.addEventListener('error', () => this.fallBack());
    return this.worker;
  }

  private fallBack(): void {
    this.failed = true;
    this.worker?.terminate();
    this.worker = undefined;
    const open = [...this.calls.values()];
    this.calls.clear();
    for (const { call, resolve, reject } of open) {
      this.runInline(call).then(resolve as (v: unknown) => void, reject);
    }
  }
}
