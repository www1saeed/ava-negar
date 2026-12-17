/** The steps from the voice to the text, in order. */
export const STAGES = [
  'input',
  'decode',
  'split',
  'recognize',
  'cleanup',
  'check',
  'learn',
] as const;
export type Stage = (typeof STAGES)[number];

/** Why Negar marks a word (`@1irani/negar/suggest`). */
export type Reason = 'unknown' | 'homophone' | 'split' | 'merge' | 'colloquial';

export type ColloquialMode = 'keep' | 'offer' | 'replace';

/** A word of the example sentence: as recognized, and what Negar would say about it. */
export interface DemoWord {
  readonly text: string;
  readonly reason?: Reason;
  /** Most likely spelling (for colloquial words: the written form). */
  readonly best?: string;
  readonly others?: readonly string[];
}

/** An illustrative recognizer output; every reason appears once or twice. */
export const DEMO_WORDS: readonly DemoWord[] = [
  { text: 'دیروز' },
  { text: 'سرکلاس', reason: 'split', best: 'سر کلاس' },
  { text: 'دانشگا', reason: 'unknown', best: 'دانشگاه', others: ['دانشکده'] },
  { text: 'خاستم', reason: 'homophone', best: 'خواستم' },
  { text: 'برم', reason: 'colloquial', best: 'بروم' },
  { text: 'کتاب خانه', reason: 'merge', best: 'کتابخانه' },
  { text: 'ولی' },
  { text: 'استاد' },
  { text: 'نیومد', reason: 'colloquial', best: 'نیامد' },
];

/** What a stage does to the example, shown under its description. Persian text needs no translation. */
export const RAW_TEXT = 'مي خواهم ساعت 9 به كتابخانه برم';
export const CLEAN_TEXT = 'می‌خواهم ساعت ۹ به کتابخانه برم';

/** Texts of the algorithm page in one language. `{x}` marks a value filled in by the page. */
export interface AlgorithmContent {
  readonly onThisPage: string;
  readonly pipeline: {
    readonly h2: string;
    readonly intro: string;
    readonly play: string;
    readonly pause: string;
    readonly example: string;
    readonly stages: Readonly<Record<Stage, { name: string; text: string; sample: string }>>;
  };
  readonly split: {
    readonly h2: string;
    readonly intro: string;
    readonly noise: string;
    readonly minPause: string;
    readonly regenerate: string;
    readonly legend: { limit: string; search: string; clear: string; short: string; cut: string };
    /** {n} number, {at} second, {length} pause length. */
    readonly cutClear: string;
    /** {n} number, {at} second. */
    readonly cutFallback: string;
    readonly points: readonly string[];
  };
  readonly words: {
    readonly h2: string;
    readonly intro: string;
    readonly mode: string;
    readonly modes: Readonly<Record<ColloquialMode, string>>;
    readonly pick: string;
    readonly sure: string;
    readonly best: string;
    readonly others: string;
    readonly reasons: Readonly<Record<Reason, { name: string; text: string }>>;
    readonly illustrative: string;
  };
  readonly learning: { readonly h2: string; readonly items: readonly string[] };
  readonly more: { readonly text: string; readonly negar: string };
}
