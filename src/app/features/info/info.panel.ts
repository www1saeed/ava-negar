import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type AfterViewInit,
  type ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { PLAY_BUILD } from '../../core/di/tokens';
import { I18n, LINKS, websiteUrl } from '../../core/i18n/i18n';
import { APP_VERSION } from '../../core/version';
import { BenchmarkPanel } from '../diagnostics/benchmark-panel';

/** About the app: version, a short explanation, the website in the current language, licences. */
@Component({
  selector: 'app-info-panel',
  templateUrl: './info.panel.html',
  imports: [BenchmarkPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InfoPanel implements AfterViewInit {
  readonly closed = output<void>();
  private readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly links = LINKS;
  protected readonly version = APP_VERSION;
  /** Google Play updates that build; the download page offers the APK. */
  protected readonly playBuild = inject(PLAY_BUILD);
  protected readonly website = computed(() => {
    const lang = this.i18n.lang();
    return {
      home: websiteUrl(lang),
      guide: websiteUrl(lang, 'guide'),
      how: websiteUrl(lang, 'how'),
      download: websiteUrl(lang, 'download'),
      privacy: websiteUrl(lang, 'privacy'),
    };
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = document.activeElement as HTMLElement | null;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal?.();
  }

  protected onClose(): void {
    this.opener?.focus();
    this.closed.emit();
  }
}
