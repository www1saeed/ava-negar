import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { WordSuggester } from '../../core/domain';
import { I18n } from '../../core/i18n/i18n';
import { AppSettings } from '../../core/settings/app-settings';
import { APP_VERSION } from '../../core/version';
import { NegarWordSuggesterAdapter } from '../../infrastructure/negar/negar-word-suggester.adapter';
import {
  createWordSuggesterWorker,
  WorkerWordSuggesterAdapter,
} from '../../infrastructure/negar/worker-word-suggester.adapter';
import { SuggestionsStore } from '../suggestions/suggestions.store';
import {
  type BenchEngine,
  type BenchResult,
  benchMarkdown,
  runSuggestBenchmark,
} from './suggest-benchmark';

/** Set once a measurement ran Negar on the main thread: its index stays built for the page. */
let mainIndexBuilt = false;

/** Instead of running on the main thread, the worker suggester fails without a worker. */
const NO_FALLBACK: WordSuggester = {
  suggest: () => Promise.reject(new Error('NO_WORKER')),
  candidates: () => Promise.reject(new Error('NO_WORKER')),
};

/**
 * Measures on this device how long marking a 5-minute transcript takes (issue #66): for both
 * marking levels, in the web worker and on the main thread. Shows the result and copies it as a
 * table for an issue. Also shows how long the last check of the editor text took.
 */
@Component({
  selector: 'app-benchmark-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm">
      <h3 class="mb-2 font-bold text-slate-800">{{ t().bench.title }}</h3>
      <p class="mb-3 text-sm text-slate-600">{{ t().bench.about }}</p>

      @if (lastCheck(); as last) {
        <p class="mb-3 text-sm text-slate-700" data-last-check>
          {{
            t().bench.lastCheck(
              i18n.number(last.words),
              i18n.number(round(last.ms)),
              last.marking === 'few' ? t().bench.few : t().bench.unknown
            )
          }}
        </p>
      }

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="btn-secondary px-4"
          [disabled]="step() !== null"
          (click)="run()"
        >
          {{ result() ? t().bench.again : t().bench.start }}
        </button>
        @if (result()) {
          <button type="button" class="btn-secondary px-4" (click)="copy()">
            {{ t().bench.copy }}
          </button>
        }
        <span class="text-sm text-slate-600" role="status">
          @if (step(); as s) {
            {{ t().bench.running(i18n.number(s.at), i18n.number(s.of)) }}
          } @else if (copied()) {
            {{ t().bench.copied }}
          } @else if (failed()) {
            {{ t().bench.failed }}
          }
        </span>
      </div>

      @if (result(); as r) {
        <div class="mt-3">
          <div class="overflow-x-auto">
            <table class="w-full text-start text-sm">
              <thead class="text-xs text-slate-500">
                <tr>
                  <th class="py-1 pe-2 text-start font-medium">{{ t().bench.engine }}</th>
                  <th class="py-1 pe-2 text-start font-medium">{{ t().bench.marking }}</th>
                  <th class="py-1 pe-2 text-end font-medium">{{ t().bench.first }}</th>
                  <th class="py-1 text-end font-medium">{{ t().bench.later }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (row of r.rows; track $index) {
                  <tr>
                    <td class="py-1 pe-2">
                      {{ row.engine === 'worker' ? t().bench.worker : t().bench.main }}
                    </td>
                    <td class="py-1 pe-2">
                      {{ row.level === 'few' ? t().bench.few : t().bench.unknown }}
                    </td>
                    <td class="py-1 pe-2 text-end">
                      <span dir="ltr">{{ ms(row.first) }}</span>
                      @if (row.warm) {
                        <span class="block text-xs text-slate-500">{{ t().bench.warm }}</span>
                      }
                    </td>
                    <td class="py-1 text-end" dir="ltr">
                      {{ ms(row.median) }} / {{ ms(row.max) }}
                    </td>
                  </tr>
                }
                @for (engine of r.unavailable; track engine) {
                  <tr>
                    <td class="py-1 pe-2">
                      {{ engine === 'worker' ? t().bench.worker : t().bench.main }}
                    </td>
                    <td class="py-1 text-slate-500" colspan="3">{{ t().bench.unavailable }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="mt-2 text-sm text-slate-700">
            {{ t().bench.pause(ms(r.pause.worker), ms(r.pause.main)) }}
          </p>
          <p class="text-sm text-slate-700">
            {{ t().bench.candidates(i18n.number(r.candidates.words), ms(r.candidates.ms)) }}
          </p>
        </div>
      }
    </section>
  `,
})
export class BenchmarkPanel {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  private readonly settings = inject(AppSettings);
  private readonly suggestions = inject(SuggestionsStore, { optional: true });

  protected readonly lastCheck = computed(() => this.suggestions?.lastCheck() ?? null);
  protected readonly step = signal<{ at: number; of: number } | null>(null);
  protected readonly result = signal<BenchResult | null>(null);
  protected readonly failed = signal(false);
  protected readonly copied = signal(false);

  protected round(v: number): number {
    return Math.round(v);
  }

  protected ms(v: number | undefined): string {
    return v === undefined ? '–' : `${this.i18n.number(Math.round(v))} ms`;
  }

  protected async run(): Promise<void> {
    if (this.step()) return;
    this.failed.set(false);
    this.copied.set(false);
    this.step.set({ at: 0, of: 1 });
    try {
      const result = await runSuggestBenchmark(
        {
          create: (engine: BenchEngine): WordSuggester | null => {
            // The main thread as the app's fallback uses it: without the context model.
            if (engine === 'main')
              return new NegarWordSuggesterAdapter(undefined, { contextModel: false });
            if (typeof Worker === 'undefined') return null;
            // No quiet fallback to the main thread: a failing worker fails the measurement.
            // Both engines without the context model: the same work, so only the threading differs.
            return new WorkerWordSuggesterAdapter(
              () => createWordSuggesterWorker({ contextModel: false }),
              NO_FALLBACK,
            );
          },
          // The main thread keeps Negar's index for the page once built; without workers the app
          // itself builds it there.
          warm: (engine) => engine === 'main' && (mainIndexBuilt || typeof Worker === 'undefined'),
          dispose: (s) => (s as Partial<WorkerWordSuggesterAdapter>).dispose?.(),
        },
        { onStep: (at, of) => this.step.set({ at, of }) },
      );
      this.result.set(result);
    } catch {
      this.failed.set(true);
    } finally {
      mainIndexBuilt = true;
      this.step.set(null);
    }
  }

  protected async copy(): Promise<void> {
    const result = this.result();
    if (!result) return;
    try {
      await navigator.clipboard.writeText(benchMarkdown(result, this.device()));
      this.copied.set(true);
    } catch {
      this.failed.set(true);
    }
  }

  /** What the numbers depend on; nothing that identifies the user. */
  private device(): Record<string, string> {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const last = this.lastCheck();
    return {
      App: `AVA Negar ${APP_VERSION} (${Capacitor.isNativePlatform() ? 'Android app' : 'web app'})`,
      Browser: navigator.userAgent,
      'CPU cores': String(navigator.hardwareConcurrency ?? '?'),
      'Device memory': nav.deviceMemory ? `${nav.deviceMemory} GB` : 'unknown',
      'Web worker': typeof Worker === 'undefined' ? 'not available (main thread)' : 'available',
      'Marking setting': this.settings.marking(),
      ...(last
        ? {
            'Last check of the editor text (after a dictation, typing or a settings change)': `${last.words} words, ${Math.round(last.ms)} ms (${last.marking})`,
          }
        : {}),
    };
  }
}
