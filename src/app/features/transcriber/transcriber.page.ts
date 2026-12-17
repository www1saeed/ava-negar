import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnInit,
  signal,
} from '@angular/core';
import { ShareService } from '../../infrastructure/platform/share.service';
import { ModelSettingsPanel } from '../settings/model-settings.panel';
import { TranscriberStore } from './transcriber.store';

const STATUS_LABEL = {
  idle: 'آماده',
  recording: 'در حال ضبط…',
  transcribing: 'در حال تبدیل روی دستگاه…',
} as const;

@Component({
  selector: 'app-transcriber',
  imports: [ModelSettingsPanel],
  templateUrl: './transcriber.page.html',
  providers: [TranscriberStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranscriberPage implements OnInit {
  protected readonly store = inject(TranscriberStore);
  private readonly shareService = inject(ShareService);

  protected readonly showDiff = signal(false);
  protected readonly showSettings = signal(false);
  protected readonly busy = computed(
    () => this.store.recordingStatus() !== 'idle' || this.store.pendingAction() !== null,
  );
  protected readonly toast = signal<string | null>(null);
  protected readonly statusLabel = computed(() => STATUS_LABEL[this.store.recordingStatus()]);

  ngOnInit(): void {
    void this.store.init();
  }

  protected onTextInput(event: Event): void {
    this.store.text.set((event.target as HTMLTextAreaElement).value);
  }

  protected onNegarToggle(event: Event): void {
    this.store.setNegarEnabled((event.target as HTMLInputElement).checked);
  }

  protected async copy(): Promise<void> {
    await this.shareService.copy(this.store.text());
    this.flash('کپی شد');
  }

  protected async share(): Promise<void> {
    const shared = await this.shareService.share(this.store.text());
    if (!shared) this.flash('اشتراک‌گذاری در دسترس نیست؛ متن کپی شد');
  }

  protected closeSettings(): void {
    this.showSettings.set(false);
    // The active model or its files may have changed.
    void this.store.init();
  }

  protected clear(): void {
    this.store.clear();
    this.showDiff.set(false);
  }

  private flash(message: string): void {
    this.toast.set(message);
    setTimeout(() => this.toast.set(null), 2000);
  }
}
