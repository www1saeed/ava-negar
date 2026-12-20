import { SupersededError, type WordSuggester } from '../../core/domain';
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';
import {
  type SuggesterCall,
  type SuggesterReply,
  type SuggesterWorker,
  WorkerWordSuggesterAdapter,
} from './worker-word-suggester.adapter';

/** A worker that runs Negar in the same thread, with messages copied as a real worker would. */
class FakeWorker implements SuggesterWorker {
  readonly sent: SuggesterCall[] = [];
  terminated = false;
  // Without the context model: no test should load it into the shared Negar module.
  private readonly negar = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
  private onMessage?: (e: Event) => void;
  private onError?: (e: Event) => void;

  postMessage(message: SuggesterCall): void {
    const call = structuredClone(message);
    this.sent.push(call);
    const run =
      call.method === 'suggest'
        ? this.negar.suggest(call.text, call.request)
        : this.negar.candidates(call.text, call.request);
    void run.then((result) =>
      this.onMessage?.({
        data: structuredClone({ id: call.id, result }),
      } as MessageEvent<SuggesterReply>),
    );
  }

  addEventListener(type: 'message' | 'error', listener: (e: never) => void): void {
    const handler = listener as unknown as (e: Event) => void;
    if (type === 'message') this.onMessage = handler;
    else this.onError = handler;
  }

  /** Sends an event, not an answer, as the worker does when its suggestions improved. */
  emit(data: SuggesterReply): void {
    this.onMessage?.({ data } as MessageEvent<SuggesterReply>);
  }

  crash(): void {
    this.onError?.(new Event('error'));
  }

  terminate(): void {
    this.terminated = true;
  }
}

const inlineSpy = () => {
  const negar = new NegarWordSuggesterAdapter(undefined, { contextModel: false });
  const calls: string[] = [];
  const inline: WordSuggester = {
    suggest: (text, request) => (calls.push(text), negar.suggest(text, request)),
    candidates: (word, request) => (calls.push(word), negar.candidates(word, request)),
  };
  return { inline, calls };
};

describe('WorkerWordSuggesterAdapter', () => {
  it('suggests in the worker, learned corrections included', async () => {
    const worker = new FakeWorker();
    const { inline, calls } = inlineSpy();
    const adapter = new WorkerWordSuggesterAdapter(() => worker, inline);
    const learned = new Map([['سد', 'سدّ']]);
    const [word] = await adapter.suggest('سد', { learned });
    expect(word).toMatchObject({ best: 'سدّ', reasons: ['learned'] });
    expect(await adapter.candidates('سد')).toContain('صد');
    expect(worker.sent.map((c) => c.method)).toEqual(['suggest', 'candidates']);
    expect(calls).toEqual([]);
  });

  it('passes on that the suggestions improved', async () => {
    const worker = new FakeWorker();
    const adapter = new WorkerWordSuggesterAdapter(() => worker);
    const improved = vi.fn();
    adapter.onImproved(improved);
    await adapter.suggest('کتاب');
    worker.emit({ event: 'improved' });
    expect(improved).toHaveBeenCalledTimes(1);
  });

  it('runs on the main thread when the worker cannot start', async () => {
    const { inline, calls } = inlineSpy();
    const adapter = new WorkerWordSuggesterAdapter(() => {
      throw new Error('no workers');
    }, inline);
    expect((await adapter.suggest('سد'))[0].candidates).toContain('صد');
    expect(calls).toEqual(['سد']);
  });

  it('finishes open calls on the main thread when the worker crashes', async () => {
    const worker = new FakeWorker();
    worker.postMessage = (m) => void worker.sent.push(m); // never answers
    const { inline, calls } = inlineSpy();
    const adapter = new WorkerWordSuggesterAdapter(() => worker, inline);
    const pending = adapter.suggest('سد');
    worker.crash();
    expect((await pending)[0].candidates).toContain('صد');
    expect(worker.terminated).toBe(true);
    await adapter.candidates('سد');
    expect(calls).toEqual(['سد', 'سد']);
    expect(worker.sent).toHaveLength(1);
  });

  it('keeps only the latest background check waiting while the worker is busy', async () => {
    const worker = new FakeWorker();
    const held: SuggesterCall[] = [];
    const answer = worker.postMessage.bind(worker);
    worker.postMessage = (m) => void held.push(m); // answered by hand below
    const adapter = new WorkerWordSuggesterAdapter(() => worker, inlineSpy().inline);
    const first = adapter.suggest('سد', { scan: true });
    const outdated = adapter.suggest('سد ب', { scan: true });
    const latest = adapter.suggest('سد بزرگ', { scan: true });
    const opened = adapter.candidates('سد');
    const correction = adapter.suggest('موزوع');
    await expect(outdated).rejects.toBeInstanceOf(SupersededError);
    // The spellings and the correction did not wait behind the checks.
    expect(held.map((c) => c.text)).toEqual(['سد', 'سد', 'موزوع']);
    const release = async () => {
      worker.postMessage = answer;
      for (const call of held.splice(0)) answer(call);
      await first;
      await opened;
      await correction;
    };
    await release();
    expect((await latest).map((w) => w.text)).toEqual(['سد', 'بزرگ']);
    expect(worker.sent.map((c) => c.text)).toEqual(['سد', 'سد', 'موزوع', 'سد بزرگ']);
  });
});
