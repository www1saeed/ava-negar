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
 * `context`). It loads in the background: checks before it is ready, or while it cannot be loaded,
 * work without it, and a failed load is tried again on the next check.
 */
export class NegarWordSuggesterAdapter implements WordSuggester {
  private module?: Promise<SuggestModule>;
  private contextLoad?: Promise<boolean>;
  private warned = false;
  private readonly improved: (() => void)[] = [];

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

  onImproved(listener: () => void): void {
    this.improved.push(listener);
  }

  /**
   * Whether the context model is loaded, once the current attempt has finished (false without
   * one). Loads the word list first if needed.
   */
  async contextModelReady(): Promise<boolean> {
    const negar = await this.negar();
    return (await this.contextLoad) ?? negar.contextModelLoaded();
  }

  private async negar(): Promise<SuggestModule> {
    this.module ??= this.load().catch((e: unknown) => {
      this.module = undefined;
      throw e;
    });
    const negar = await this.module;
    this.loadContextModel(negar);
    return negar;
  }

  /** Starts loading the context model in the background, again after a failed attempt. */
  private loadContextModel(negar: SuggestModule): void {
    if (this.options.contextModel === false || this.contextLoad || negar.contextModelLoaded())
      return;
    this.contextLoad = negar.loadContextModel().then(
      () => {
        const loaded = negar.contextModelLoaded();
        if (loaded) for (const listener of this.improved) listener();
        return loaded;
      },
      (e: unknown) => {
        if (!this.warned) console.warn('Negar context model not loaded', e);
        this.warned = true;
        this.contextLoad = undefined;
        return false;
      },
    );
  }
}
