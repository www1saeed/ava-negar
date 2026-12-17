import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  output,
} from '@angular/core';
import { ModelSettingsStore } from './model-settings.store';

const fa = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });

@Component({
  selector: 'app-model-settings',
  templateUrl: './model-settings.panel.html',
  providers: [ModelSettingsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelSettingsPanel implements OnInit {
  protected readonly store = inject(ModelSettingsStore);

  /** Recording or transcription is running: the active model must not change. */
  readonly busy = input(false);
  readonly closed = output<void>();

  protected readonly locked = computed(() => this.busy() || this.store.job() !== null);

  ngOnInit(): void {
    void this.store.refresh();
  }

  protected megabytes(bytes: number): string {
    return fa.format(bytes / 1_000_000);
  }

  protected number(value: number): string {
    return fa.format(value);
  }
}
