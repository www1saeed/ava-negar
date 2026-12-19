import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { de } from '../algorithm/content/de';
import { en } from '../algorithm/content/en';
import { fa } from '../algorithm/content/fa';
import { APP_SETTINGS, envelope, splitDemo, syntheticSpeech } from '../algorithm/pause-demo';
import {
  DEMO_WORDS,
  STAGES,
  type AlgorithmContent,
  type ColloquialMode,
  type Reason,
  type Stage,
} from '../algorithm/types';
import { LINKS, langPrefix, type Lang, type SiteContent } from '../content/types';
import { articleData, PageMeta } from '../page-meta';

const ALGORITHM: Readonly<Record<Lang, AlgorithmContent>> = { fa, en, de };
const LOCALES: Readonly<Record<Lang, string>> = { fa: 'fa-IR', en: 'en', de: 'de' };

/** The made-up recording of the splitting demo. */
const RATE = 2000;
const SECONDS = 75;
const WIDTH = 760;
const COLUMNS = 750;
/** Horizontal position of a second in the demo's drawing. */
const x = (seconds: number) => 5 + (seconds / SECONDS) * COLUMNS;

/** Underline colour per reason; complete class names, so Tailwind finds them. */
const REASON_CLASS: Readonly<Record<Reason, string>> = {
  unknown: 'decoration-red-500',
  homophone: 'decoration-violet-500',
  split: 'decoration-amber-500',
  merge: 'decoration-amber-500',
  colloquial: 'decoration-sky-500',
};

/** Fills `{name}` placeholders. */
function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

/** The algorithm explained with three live demos: the pipeline, pause splitting, word marks. */
@Component({
  selector: 'site-algorithm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './algorithm.page.html',
})
export class AlgorithmPage {
  readonly lang = input.required<Lang>();
  readonly content = input.required<SiteContent>();
  protected readonly a = computed(() => ALGORITHM[this.lang()]);
  protected readonly prefix = computed(() => langPrefix(this.lang()));
  protected readonly links = LINKS;
  protected readonly reasonClass = REASON_CLASS;
  private readonly document = inject(DOCUMENT);
  private readonly number = computed(
    () => new Intl.NumberFormat(LOCALES[this.lang()], { maximumFractionDigits: 1 }),
  );
  protected readonly format = (value: number) => this.number().format(value);

  // Pipeline: one step at a time, played automatically on request.
  protected readonly stages = STAGES;
  protected readonly stage = signal<Stage>('input');
  protected readonly playing = signal(false);
  private timer?: ReturnType<typeof setInterval>;

  // Pause splitting, on a recording made up from a seed.
  protected readonly width = WIDTH;
  protected readonly seed = signal(3);
  protected readonly noise = signal(0.02);
  protected readonly minPauseMs = signal(APP_SETTINGS.minPauseMs);
  private readonly samples = computed(() =>
    syntheticSpeech(SECONDS, RATE, this.seed(), this.noise()),
  );
  protected readonly wave = computed(() =>
    envelope(this.samples(), COLUMNS)
      .map(([lo, hi], c) => `M${5 + c} ${70 - hi * 55}V${70 - lo * 55}`)
      .join(''),
  );
  protected readonly cuts = computed(() =>
    splitDemo(this.samples(), RATE, { ...APP_SETTINGS, minPauseMs: this.minPauseMs() }).map(
      (cut, i, all) => ({
        ...cut,
        x: x(cut.at),
        searchX: x(cut.searchFrom),
        limitX: x(cut.limit),
        pieceX: i === 0 ? x(0) : x(all[i - 1].at),
        pauses: cut.pauses.map((p) => ({
          ...p,
          x: x(p.start),
          w: Math.max(1, x(p.end) - x(p.start)),
        })),
      }),
    ),
  );
  protected readonly lastPieceX = computed(() => this.cuts().at(-1)?.x ?? x(0));
  protected readonly ticks = Array.from({ length: SECONDS / 15 + 1 }, (_, i) => ({
    x: x(i * 15),
    seconds: i * 15,
  }));
  protected readonly cutTexts = computed(() =>
    this.cuts().map((cut, i) => {
      const values = { n: this.format(i + 1), at: this.format(cut.at) };
      return cut.chosen
        ? fill(this.a().split.cutClear, {
            ...values,
            length: this.format(cut.chosen.end - cut.chosen.start),
          })
        : fill(this.a().split.cutFallback, values);
    }),
  );

  // Word marks, with the colloquial setting of the app.
  protected readonly modes: readonly ColloquialMode[] = ['keep', 'offer', 'replace'];
  protected readonly mode = signal<ColloquialMode>('offer');
  protected readonly selected = signal<number | undefined>(undefined);
  protected readonly words = computed(() =>
    DEMO_WORDS.map((word) => {
      const colloquial = word.reason === 'colloquial';
      const marked = !!word.reason && !(colloquial && this.mode() === 'keep');
      const spokenFirst = colloquial && this.mode() === 'offer';
      // Prefer written: the app writes the written form into the text, the spoken one stays an option.
      const written = colloquial && this.mode() === 'replace';
      return {
        ...word,
        shown: written ? (word.best ?? word.text) : word.text,
        marked,
        best: spokenFirst ? word.text : (word.best ?? word.text),
        others: spokenFirst ? [word.best ?? ''] : colloquial ? [word.text] : (word.others ?? []),
      };
    }),
  );
  protected readonly picked = computed(() => {
    const i = this.selected();
    return i === undefined ? undefined : this.words()[i];
  });

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const t = this.content();
      const page = t.pages.algorithm;
      meta.set({
        lang: t.lang,
        dir: t.dir,
        title: `${page.title} – ${t.siteName}`,
        description: page.lead,
        path: 'algorithm',
        structuredData: articleData(t, 'algorithm'),
      });
    });
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected togglePlay(): void {
    if (this.playing()) {
      clearInterval(this.timer);
      this.playing.set(false);
      return;
    }
    this.playing.set(true);
    const step = () => {
      const next = STAGES[(STAGES.indexOf(this.stage()) + 1) % STAGES.length];
      this.stage.set(next);
      if (next === STAGES.at(-1)) {
        clearInterval(this.timer);
        this.playing.set(false);
      }
    };
    if (this.stage() === STAGES.at(-1)) this.stage.set(STAGES[0]);
    this.timer = setInterval(step, 2500);
  }

  protected pickStage(stage: Stage): void {
    clearInterval(this.timer);
    this.playing.set(false);
    this.stage.set(stage);
  }

  protected setMode(mode: ColloquialMode): void {
    this.mode.set(mode);
    if (this.picked() && !this.picked()?.marked) this.selected.set(undefined);
  }

  /** In-page links without leaving the route (the site has a base href). */
  protected jump(event: Event, id: string): void {
    const target = this.document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: 'smooth' });
  }

  protected numberInput(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }
}
