import type { AsrModelFile, AsrModelSpec } from 'capacitor-offline-asr';

/**
 * Boost per hotword token. On a test recording, 3.5 to 5 recognized most listed terms without
 * inserting them where they were not said; 7 inserted them (docs/shenava-transducer-validation.md).
 */
export const HOTWORDS_SCORE = 4;
/** More terms make decoding slower and false insertions likelier. */
export const MAX_HOTWORDS = 200;
const MAX_LENGTH = 60;

/**
 * Files a model works without: the BPE vocabulary only serves hotwords. A model installed before
 * it was added stays installed; the file is fetched when the user first saves hotwords.
 */
export function isOptionalFile(file: AsrModelFile): boolean {
  return file.role === 'bpeVocab';
}

/** Only transducer models with their own BPE vocabulary can use hotwords. */
export function supportsHotwords(spec: AsrModelSpec): boolean {
  return spec.type === 'nemo_transducer' && spec.files.some((f) => f.role === 'bpeVocab');
}

/**
 * One term or phrase per line, in the spelling the recognizer writes: Arabic ي/ك become ی/ک,
 * vowel marks are removed, and anything else that is not a Persian letter becomes a space. That
 * includes ZWNJ, which the model never writes and which makes the encoder drop the line.
 * Empty, repeated and overlong lines are dropped.
 */
export function normalizeHotwords(text: string): string[] {
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const term = line
      .normalize('NFKC')
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u064b-\u065f\u0670]/g, '')
      // Only Persian/Arabic letters: digits, Latin and punctuation are not in the model's
      // vocabulary, and `:` or `/` have a meaning in the hotwords file.
      .replace(/[^\u0621-\u064a\u066e-\u06d3\u06d5\u06fa-\u06ff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (term && term.length <= MAX_LENGTH) seen.add(term);
    if (seen.size === MAX_HOTWORDS) break;
  }
  return [...seen];
}

/** A learned correction, as far as hotwords need it. */
export interface LearnedTerm {
  /** The word as the recognizer wrote it. */
  readonly key: string;
  /** What the user wanted the recognizer to write. */
  readonly value: string;
  readonly hits: number;
  readonly updatedAt: number;
  /** Learned without neighbours: the correction applies everywhere. */
  readonly everywhere: boolean;
  /** Learned in this app by correcting text (not imported from Negar's Pinglish corrections). */
  readonly learnedHere: boolean;
}

/**
 * The words the user taught by correcting recognized text, most used and then newest first, so the
 * cap keeps the ones that matter. A hotword applies everywhere, so only corrections that do too
 * count: learned without neighbours, or the same correction learned in two or more places. One
 * learned for one context only would push its word where the original was right. Entries
 * imported from Negar map Pinglish to Persian and say nothing about the recognizer: left out.
 */
export function learnedHotwords(items: readonly LearnedTerm[]): string[] {
  const here = items.filter((i) => i.learnedHere);
  const id = (i: LearnedTerm) => `${i.key}\u0000${i.value}`;
  const places = new Map<string, number>();
  for (const i of here) places.set(id(i), (places.get(id(i)) ?? 0) + 1);
  const general = here.filter((i) => i.everywhere || places.get(id(i))! >= 2);
  const ranked = general.sort((a, b) => b.hits - a.hits || b.updatedAt - a.updatedAt);
  return normalizeHotwords(ranked.map((i) => i.value).join('\n'));
}

/**
 * The user's own list first, then the learned words that still fit under the cap (taken in rank
 * order). The learned part is sorted, so a new ranking that keeps the same words gives the same
 * list: the engine's cache keys include the list, and an equal list needs no new recognizer.
 */
export function combineHotwords(own: readonly string[], learned: readonly string[]): string[] {
  const mine = normalizeHotwords(own.join('\n'));
  const taken = new Set(mine);
  const extra = normalizeHotwords(learned.join('\n'))
    .filter((term) => !taken.has(term))
    .slice(0, Math.max(0, MAX_HOTWORDS - mine.length))
    .sort();
  return [...mine, ...extra];
}

/** Where a model's optional files live: checking is local and fast, completing goes online. */
export interface OptionalModelFiles {
  /** Every optional file of the model is on the device, complete. */
  hasOptionalFiles(modelId: string): Promise<boolean>;
  /** Fetches and verifies the optional files an installed model lacks. */
  completeOptionalFiles(modelId: string): Promise<void>;
}

/**
 * Turns the active spec into the one the engine loads. Hotwords and the vocabulary stay only when
 * the vocabulary is on the device; otherwise the engine decodes with greedy search at once and the
 * vocabulary is fetched in the background. Because the result differs once it has arrived, the
 * next load rebuilds the recognizer with hotwords.
 */
export class HotwordSpecs {
  private readonly fetching = new Set<string>();

  constructor(private readonly files: OptionalModelFiles) {}

  async resolve(spec: AsrModelSpec): Promise<AsrModelSpec> {
    if (spec.hotwords?.length) {
      const present = await this.files.hasOptionalFiles(spec.id).catch(() => false);
      if (present) return spec;
      this.fetchInBackground(spec.id);
    }
    const plain: AsrModelSpec = { ...spec, files: spec.files.filter((f) => !isOptionalFile(f)) };
    delete plain.hotwords;
    delete plain.hotwordsScore;
    return plain;
  }

  private fetchInBackground(modelId: string): void {
    if (this.fetching.has(modelId)) return;
    this.fetching.add(modelId);
    this.files
      .completeOptionalFiles(modelId)
      .catch(() => undefined) // Offline or failed: the next transcription tries again.
      .finally(() => this.fetching.delete(modelId));
  }
}
