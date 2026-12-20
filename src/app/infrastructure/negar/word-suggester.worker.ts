/// <reference lib="webworker" />
import { NegarWordSuggesterAdapter } from './negar-word-suggester.adapter';
import type { SuggesterCall, SuggesterReply } from './worker-word-suggester.adapter';

/**
 * Word suggestions off the main thread: Negar's word list is indexed here, so the editor stays
 * responsive while a long transcript is checked.
 */
// A worker named "no-context" leaves the context model out (the benchmark's threading baseline).
const negar = new NegarWordSuggesterAdapter(undefined, {
  contextModel: self.name !== 'no-context',
});
// The context model loaded: results from before it may be stale.
negar.onImproved(() => postMessage({ event: 'improved' } satisfies SuggesterReply));

addEventListener('message', async ({ data }: MessageEvent<SuggesterCall>) => {
  let reply: SuggesterReply;
  try {
    const result =
      data.method === 'suggest'
        ? await negar.suggest(data.text, data.request)
        : await negar.candidates(data.text, data.request);
    reply = { id: data.id, result };
  } catch (e) {
    reply = { id: data.id, error: String(e) };
  }
  postMessage(reply);
});
