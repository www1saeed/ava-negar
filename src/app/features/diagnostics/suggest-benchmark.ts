import type { MarkingLevel, WordSuggester } from '../../core/domain';

/**
 * Sentences of everyday speech with recognizer errors of the kind a poor recording produces
 * (dropped vowels, letters that sound alike, made-up words). Written for this measurement: no
 * real recording, no user text.
 */
const SENTENCES = [
  'امروز صبح زود از خواب بیدار شدم و بعد از صبحانه به محل کارم رفتم',
  'هوا خیلی سرد بود و باد شدیدی می‌وزید ولی خیابان‌ها شلوغ بودند',
  'در راه به یک دوست قدیمی برخوردم که سال‌ها او را ندیده بودم',
  'او گفت که به تازگی از سفر برگشته و کار تازه‌ای پیدا کرده است',
  'قرار گذاشتیم که هفته بعد با هم به یک رستوران خوب برویم',
  'بعد از ظهر جلسه‌ای داشتیم درباره برنامه سال آینده و بودجه شرکت',
  'مدیر ما گفت که باید هزینه‌ها را کم کنیم و روی پروژه‌های مهم تمرکز کنیم',
  'من پیشنهاد دادم که یک گروه کوچک برای بررسی این موضوع تشکیل شود',
  'امروز صبح به بیمرستن رفتم تا جواب آزمایش مادرم را بگیرم',
  'دکتر گفت که حالش بهتر شده و فقط باید داروهایش را مرتب بخورد',
  'کتبخنه شهر بسته بود و نتوانستم کتابی را که می‌خواستم پیدا کنم',
  'او زنبلیک گفت که فردا میاد و با هم درباره اغتصاد صحبت می‌کنیم',
  'شب با خانواده شام خوردیم و درباره کارهای این هفته حرف زدیم',
  'بچه‌ها از مدرسه و دوستانشان گفتند و ما هم از روزمان تعریف کردیم',
  'قبل از خواب کمی کتاب خواندم و به برنامه‌های فردا فکر کردم',
];

/** About 150 words a minute: a 5-minute transcript is about 750 words. */
export const BENCH_WORDS = 750;

/** A transcript of `words` words (default: 5 minutes of speech), one sentence per line. */
export function benchTranscript(words = BENCH_WORDS): string {
  const lines: string[] = [];
  let count = 0;
  for (let i = 0; count < words; i++) {
    const sentence = SENTENCES[i % SENTENCES.length];
    lines.push(sentence);
    count += sentence.split(/\s+/).length;
  }
  return lines.join('\n');
}

export type BenchEngine = 'worker' | 'main';

export interface BenchRow {
  readonly engine: BenchEngine;
  readonly level: MarkingLevel;
  /** The first check of the engine, ms; undefined for the levels after it. */
  readonly first?: number;
  /**
   * The first check found the index already built (the main thread keeps it for the page once
   * built): it is no cold start then.
   */
  readonly warm?: boolean;
  /** Median and slowest of the later checks, ms. */
  readonly median: number;
  readonly max: number;
  /** Words marked. */
  readonly marked: number;
}

export interface BenchResult {
  readonly words: number;
  readonly rows: readonly BenchRow[];
  /** Engines this device cannot run (no web worker): no rows for them. */
  readonly unavailable: readonly BenchEngine[];
  /** Longest time the page could not respond while each engine checked, ms. */
  readonly pause: Readonly<Partial<Record<BenchEngine, number>>>;
  /** Spellings searched on demand (as when a word is opened), through the worker if there is one. */
  readonly candidates: {
    readonly engine: BenchEngine;
    readonly words: number;
    readonly ms: number;
  };
}

export interface BenchEngines {
  /**
   * A fresh suggester of each kind, or null when the device cannot run it. The worker one must not
   * fall back to the main thread: it should fail instead, so its numbers are the worker's.
   */
  readonly create: (engine: BenchEngine) => WordSuggester | null;
  /** Whether the engine's index is already built (a repeated run on the main thread). */
  readonly warm?: (engine: BenchEngine) => boolean;
  readonly dispose?: (suggester: WordSuggester) => void;
}

export interface BenchOptions {
  readonly text?: string;
  /** Later checks per engine and level. */
  readonly runs?: number;
  readonly now?: () => number;
  /** Called before each step, with the step and the number of steps. */
  readonly onStep?: (step: number, steps: number) => void;
}

const LEVELS: readonly MarkingLevel[] = ['few', 'unknown'];
const ENGINES: readonly BenchEngine[] = ['worker', 'main'];
const CANDIDATE_WORDS = 30;

/**
 * Measures how long marking a transcript takes, as the editor does it after a dictation: for each
 * engine (web worker, main thread) and marking level, the first check and the later ones, and the
 * longest pause of the page meanwhile. Then the on-demand spellings for opened words. Every
 * suggester it made is disposed at the end, also when a step fails.
 */
export async function runSuggestBenchmark(
  engines: BenchEngines,
  options: BenchOptions = {},
): Promise<BenchResult> {
  const text = options.text ?? benchTranscript();
  const runs = options.runs ?? 5;
  const now = options.now ?? (() => performance.now());
  const made = new Map<BenchEngine, WordSuggester>();
  const unavailable: BenchEngine[] = [];
  try {
    for (const engine of ENGINES) {
      const suggester = engines.create(engine);
      if (suggester) made.set(engine, suggester);
      else unavailable.push(engine);
    }
    const steps = made.size * LEVELS.length * (runs + 1) + 1;
    let step = 0;
    const tick = () => options.onStep?.(++step, steps);

    const rows: BenchRow[] = [];
    const pause: Partial<Record<BenchEngine, number>> = {};
    let unknownWords: string[] = [];

    for (const [engine, suggester] of made) {
      const warm = engines.warm?.(engine) ?? false;
      const watch = watchPauses(now);
      try {
        let firstOfEngine = true;
        for (const level of LEVELS) {
          const request = { marking: level, colloquial: 'offer' as const };
          const times: number[] = [];
          let first: number | undefined;
          let marked = 0;
          for (let i = 0; i <= runs; i++) {
            tick();
            await idle();
            const t0 = now();
            const words = await suggester.suggest(text, request);
            const ms = now() - t0;
            marked = words.filter((w) => w.uncertain).length;
            if (level === 'unknown' && !unknownWords.length) {
              unknownWords = unique(words.filter((w) => w.known === false).map((w) => w.text));
            }
            // The first check of an engine builds its index; the first of the next level does not.
            if (i === 0) {
              if (firstOfEngine) first = ms;
              firstOfEngine = false;
            } else {
              times.push(ms);
            }
          }
          rows.push({
            engine,
            level,
            first,
            ...(first !== undefined && warm ? { warm: true } : {}),
            median: median(times),
            max: Math.max(...times),
            marked,
          });
        }
      } finally {
        pause[engine] = watch.stop();
      }
    }

    tick();
    const engine: BenchEngine = made.has('worker') ? 'worker' : 'main';
    const sample = unknownWords.slice(0, CANDIDATE_WORDS);
    const t0 = now();
    for (const word of sample) await made.get(engine)!.candidates(word);
    const candidates = { engine, words: sample.length, ms: now() - t0 };

    return {
      words: text.split(/\s+/).filter(Boolean).length,
      rows,
      unavailable,
      pause,
      candidates,
    };
  } finally {
    for (const suggester of made.values()) engines.dispose?.(suggester);
  }
}

/** The result as a Markdown table, in English, to paste into an issue. */
export function benchMarkdown(result: BenchResult, device: Record<string, string>): string {
  const ms = (v: number | undefined) => (v === undefined ? '–' : `${Math.round(v)} ms`);
  const engineName = (e: BenchEngine) => (e === 'worker' ? 'Web worker' : 'Main thread');
  const pauses = (Object.entries(result.pause) as [BenchEngine, number][]).map(
    ([e, v]) => `${ms(v)} with the ${e === 'worker' ? 'web worker' : 'main thread'}`,
  );
  const n = result.candidates.words;
  const lines = [
    `Suggestion benchmark: ${result.words} words (about 5 minutes of speech)`,
    '',
    'Both engines run Negar without its context model, so they do the same work.',
    '',
    ...Object.entries(device).map(([k, v]) => `- ${k}: ${v}`),
    '',
    '| Engine | Marking | First check | Later checks (median / slowest) | Marked words |',
    '|---|---|---|---|---|',
    ...result.rows.map(
      (r) =>
        `| ${engineName(r.engine)} | ${
          r.level === 'few' ? 'Only words in doubt' : 'Every unknown word'
        } | ${ms(r.first)}${r.warm ? ' (index already built)' : ''} | ${ms(r.median)} / ${ms(r.max)} | ${r.marked} |`,
    ),
    ...result.unavailable.map((e) => `| ${engineName(e)} | not available on this device | | | |`),
    '',
    `Longest pause of the page: ${pauses.join(', ')}.`,
    `Spellings on demand (${engineName(result.candidates.engine).toLowerCase()}): ${n} ${n === 1 ? 'word' : 'words'} in ${ms(result.candidates.ms)}.`,
  ];
  return lines.join('\n');
}

/** Lets the page paint (and the pause watcher run) between steps. */
function idle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The longest gap between timer ticks: how long the page could not respond. */
function watchPauses(now: () => number): { stop: () => number } {
  let last = now();
  let longest = 0;
  const timer = setInterval(() => {
    const t = now();
    longest = Math.max(longest, t - last);
    last = t;
  }, 10);
  return {
    stop: () => {
      clearInterval(timer);
      return Math.max(longest, now() - last);
    },
  };
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
