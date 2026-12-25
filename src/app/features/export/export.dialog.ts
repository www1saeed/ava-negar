import {
  type AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { TimedWord } from '../../core/export/srt';
import { I18n } from '../../core/i18n/i18n';
import { FileSaver } from '../../infrastructure/platform/file-saver';

type Format = 'txt' | 'docx' | 'srt';

const TYPES: Record<Format, string> = {
  txt: 'text/plain;charset=utf-8',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  srt: 'application/x-subrip',
};

/** Passes the text on: as text, or as a file in the format the user picks. */
@Component({
  selector: 'app-export-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-5 shadow-xl backdrop:bg-black/50"
      aria-labelledby="export-title"
      (cancel)="saving() && $event.preventDefault()"
      (close)="onClose()"
    >
      <h2 id="export-title" class="text-xl font-bold text-brand-800">{{ t().export.title }}</h2>
      <div class="mt-4 flex flex-col gap-2">
        <button type="button" class="btn-secondary" [disabled]="saving()" (click)="share()">
          {{ t().export.text }}
        </button>
        @for (format of formats; track format) {
          <button
            type="button"
            class="btn-secondary"
            [disabled]="saving() || (format === 'srt' && !words())"
            [attr.aria-describedby]="format === 'srt' ? 'export-srt-hint' : null"
            (click)="save(format)"
          >
            {{ t().export[format] }}
          </button>
        }
        <p id="export-srt-hint" class="text-sm text-slate-600">
          {{ words() ? t().export.srtHint : t().export.srtMissing }}
        </p>
        <button type="button" class="btn-tool self-center" [disabled]="saving()" (click)="close()">
          {{ t().export.cancel }}
        </button>
      </div>
      <p class="mt-2 text-sm text-red-700" role="alert">{{ failed() ? t().export.failed : '' }}</p>
    </dialog>
  `,
})
export class ExportDialog implements AfterViewInit {
  readonly text = input.required<string>();
  /** The words with their times, null where subtitles are not possible. */
  readonly words = input<readonly TimedWord[] | null>(null);
  /** The text itself goes to the share sheet. */
  readonly shareText = output<void>();
  readonly closed = output<void>();

  protected readonly t = inject(I18n).t;
  protected readonly formats: readonly Format[] = ['txt', 'docx', 'srt'];
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);
  private readonly saver = inject(FileSaver);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal?.();
  }

  /** In the same click: the browser opens its share sheet only then. */
  protected share(): void {
    this.shareText.emit();
    this.close();
  }

  protected async save(format: Format): Promise<void> {
    this.saving.set(true);
    this.failed.set(false);
    try {
      const data = await this.toBytes(format);
      await this.saver.save(`${fileName(new Date())}.${format}`, data, TYPES[format]);
      this.close();
    } catch {
      this.failed.set(true);
    } finally {
      this.saving.set(false);
    }
  }

  private async toBytes(format: Format): Promise<Uint8Array<ArrayBuffer>> {
    if (format === 'docx') return (await import('../../core/export/docx')).toDocx(this.text());
    if (format === 'txt') return new TextEncoder().encode(this.text());
    const { toSrt } = await import('../../core/export/srt');
    // With a byte order mark: some players take the file for another encoding without it.
    return new TextEncoder().encode('\uFEFF' + toSrt(this.words() ?? []));
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    // Without <dialog> support (old WebViews, tests) the close event does not come.
    if (typeof dialog.close === 'function') dialog.close();
    else this.onClose();
  }

  protected onClose(): void {
    this.closed.emit();
    this.opener?.focus();
  }
}

/** Local time, and only characters every file system takes: ava-negar-2026-01-31-0905. */
export function fileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-');
  return `ava-negar-${day}-${two(now.getHours())}${two(now.getMinutes())}`;
}
