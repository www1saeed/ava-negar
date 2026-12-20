import {
  type CandidatesRequest,
  learnedLookup,
  type SuggestRequest,
  type WordSuggester,
  type WordSuggestion,
} from '../../core/domain';

type SuggestModule = typeof import('@1irani/negar/suggest');

/**
 * WordSuggester backed by `@1irani/negar/suggest`. Its word list (about 430 KB) and its context
 * model (about 2.3 MB) are chunks of their own, loaded on first use: the app starts as fast as
 * before and stays offline (the service worker caches the chunks with the app). With the context
 * model, Negar weighs words by their neighbours and flags known words that hardly fit (reason
 * `context`); if it cannot be loaded, the suggestions work without it.
 */
export class NegarWordSuggesterAdapter implements WordSuggester {
  private module?: Promise<SuggestModule>;

  constructor(
    private readonly load: () => Promise<SuggestModule> = () => import('@1irani/negar/suggest'),
    /**
     * `contextModel: false` does not load the context model. Negar keeps a loaded model for its
     * whole JavaScript context, so this holds only while no other adapter there has loaded it.
     */
    private readonly options: { contextModel?: boolean } = {},
  ) {}

  async suggest(text: string, request: SuggestRequest = {}): Promise<readonly WordSuggestion[]> {
    if (!text.trim()) return [];
    const { suggest } = await this.negar();
    const mode = request.colloquial ?? 'offer';
    const words = suggest(text, {
      learned: request.learned?.size ? learnedLookup(request.learned) : undefined,
      colloquial: mode === 'keep' ? 'offer' : mode,
      mark: request.marking === 'unknown' ? 'unknown' : 'doubtful',
    });
    // Keep as spoken: Negar still recognizes its colloquial words, and they are left alone
    // entirely (its generic spelling rules would otherwise change میخوام or offer دیگر for دیگه).
    return mode === 'keep' ? words.filter((w) => !w.reasons.includes('colloquial')) : words;
  }

  async candidates(word: string, request: CandidatesRequest = {}): Promise<readonly string[]> {
    if (!word.trim()) return [];
    const { candidatesFor } = await this.negar();
    return candidatesFor(word, {
      prev: request.prev,
      next: request.next,
      colloquial: request.colloquial ?? true,
    });
  }

  private negar(): Promise<SuggestModule> {
    this.module ??= this.load()
      .then(async (negar) => {
        if (this.options.contextModel !== false)
          await negar.loadContextModel().catch(() => undefined);
        return negar;
      })
      .catch((e: unknown) => {
        this.module = undefined;
        throw e;
      });
    return this.module;
  }
}
