import {
  ChangeDetectionStrategy,
  Component,
  type AfterViewInit,
  computed,
  type ElementRef,
  inject,
  input,
  type OnInit,
  output,
  viewChild,
} from '@angular/core';
import { I18n, websiteUrl } from '../../core/i18n/i18n';
import { ModelSettingsStore } from './model-settings.store';

@Component({
  selector: 'app-model-settings',
  templateUrl: './model-settings.panel.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelSettingsPanel implements OnInit, AfterViewInit {
  protected readonly store = inject(ModelSettingsStore);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly website = computed(() => websiteUrl(this.i18n.lang(), 'guide'));

  /** Recording or transcription is running: the active model must not change. */
  readonly busy = input(false);
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** The control that opened the panel; gets the focus back on close. */
  private readonly opener = document.activeElement as HTMLElement | null;

  protected readonly locked = computed(() => this.busy() || this.store.job() !== null);

  ngOnInit(): void {
    void this.store.refresh();
  }

  ngAfterViewInit(): void {
    // showModal makes the rest of the page inert, so hidden controls cannot be tabbed to.
    this.dialog().nativeElement.showModal?.();
  }

  protected onClose(): void {
    this.opener?.focus();
    this.closed.emit();
  }
}
