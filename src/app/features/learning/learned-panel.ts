import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { I18n } from '../../core/i18n/i18n';
import { AppSettings } from '../../core/settings/app-settings';
import { ShareService } from '../../infrastructure/platform/share.service';
import { Icon } from '../../shared/icon';
import { Tooltip } from '../../shared/tooltip.directive';
import { type CorrectionEntry, LearnedCorrections } from './learned-corrections';

/** The learned corrections in the settings: switch, list, delete, export and import. */
@Component({
  selector: 'app-learned-panel',
  imports: [Icon, Tooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset class="settings-group">
      <legend class="settings-legend">{{ t().learning.title }}</legend>
      <label class="settings-row">
        <input
          type="checkbox"
          class="settings-check"
          aria-labelledby="learn-label"
          aria-describedby="learn-hint"
          [checked]="settings.learn()"
          (change)="settings.setLearn($any($event.target).checked)"
        />
        <span>
          <span id="learn-label" class="block font-medium">{{ t().learning.learn }}</span>
          <span id="learn-hint" class="block text-sm text-slate-500">{{
            t().learning.learnHint
          }}</span>
        </span>
      </label>

      <p class="px-1 text-sm text-slate-700" role="status">
        {{ t().learning.count(learned.size(), i18n.number(learned.size())) }}
        @if (message(); as m) {
          <span class="block" [class.text-red-700]="m.error">{{ m.text }}</span>
        }
      </p>

      @if (showList() && learned.size()) {
        <ul class="max-h-64 divide-y divide-slate-100 overflow-y-auto px-1">
          @for (entry of learned.list(); track $index) {
            <li class="flex items-center justify-between gap-2 py-1.5">
              <span class="min-w-0">
                <span class="block" dir="rtl" lang="fa"
                  >{{ entry.key }} ← <strong>{{ entry.value }}</strong></span
                >
                <span class="block text-xs text-slate-500">{{ where(entry) }}</span>
              </span>
              <button
                type="button"
                class="btn-icon size-11 shrink-0 border-transparent bg-transparent shadow-none"
                [appTooltip]="t().learning.remove(entry.key, entry.value)"
                (click)="learned.remove(entry)"
              >
                <app-icon name="close" [size]="18" />
              </button>
            </li>
          }
        </ul>
      }

      <div class="flex flex-wrap gap-1.5 px-1">
        @if (learned.size()) {
          <button
            type="button"
            class="btn-secondary"
            [attr.aria-expanded]="showList()"
            (click)="showList.set(!showList())"
          >
            {{ showList() ? t().learning.hide : t().learning.show }}
          </button>
          <button type="button" class="btn-secondary" (click)="exportFile()">
            {{ t().learning.export }}
          </button>
        }
        <label class="btn-secondary inline-flex cursor-pointer items-center">
          {{ t().learning.import }}
          <input
            type="file"
            class="sr-only"
            accept="application/json,.json"
            (change)="importFile($event)"
          />
        </label>
        @if (learned.size()) {
          <button
            type="button"
            class="btn-secondary text-red-700"
            (click)="confirmClear() ? clearAll() : confirmClear.set(true)"
          >
            {{ confirmClear() ? t().learning.confirmClear : t().learning.clear }}
          </button>
        }
      </div>
      <p class="px-1 text-xs text-slate-500">{{ t().learning.shareFormat }}</p>
    </fieldset>
  `,
})
export class LearnedPanel {
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly settings = inject(AppSettings);
  protected readonly learned = inject(LearnedCorrections);
  private readonly share = inject(ShareService);
  protected readonly showList = signal(false);
  protected readonly confirmClear = signal(false);
  protected readonly message = signal<{ text: string; error: boolean } | null>(null);

  protected where(entry: CorrectionEntry): string {
    const t = this.t().learning;
    const parts = [
      ...(entry.prev ? [t.after(entry.prev)] : []),
      ...(entry.next ? [t.before(entry.next)] : []),
    ];
    return parts.length ? parts.join(', ') : t.everywhere;
  }

  protected clearAll(): void {
    this.learned.clear();
    this.confirmClear.set(false);
    this.showList.set(false);
  }

  /** A JSON file in Negar's format: a download in the browser, the share sheet in the app. */
  protected async exportFile(): Promise<void> {
    const json = this.learned.exportJSON();
    if (Capacitor.isNativePlatform()) {
      await this.share.share(json);
      return;
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ava-negar-corrections.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url));
  }

  protected async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const count = this.learned.importJSON(await file.text());
      this.message.set({ text: this.t().learning.imported(this.i18n.number(count)), error: false });
    } catch {
      this.message.set({ text: this.t().learning.importFailed, error: true });
    }
  }
}
