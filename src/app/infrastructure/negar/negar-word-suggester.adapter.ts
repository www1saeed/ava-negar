import type { SuggestRequest, WordSuggester, WordSuggestion } from '../../core/domain';

type SuggestModule = typeof import('@1irani/negar/suggest');

/**
 * WordSuggester backed by `@1irani/negar/suggest`. Its word list (about 430 KB) is a chunk of its
 * own, loaded on first use: the app starts as fast as before and stays offline (the service worker
 * caches the chunk with the app).
 */
export class NegarWordSuggesterAdapter implements WordSuggester {
  private module?: Promise<SuggestModule>;

  constructor(
    private readonly load: () => Promise<SuggestModule> = () => import('@1irani/negar/suggest'),
  ) {}

  async suggest(text: string, request: SuggestRequest = {}): Promise<readonly WordSuggestion[]> {
    if (!text.trim()) return [];
    this.module ??= this.load().catch((e: unknown) => {
      this.module = undefined;
      throw e;
    });
    const { suggest } = await this.module;
    const mode = request.colloquial ?? 'offer';
    return suggest(text, {
      learned: request.learned,
      colloquial: mode === 'keep' ? 'off' : mode,
    });
  }
}
