import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type AfterViewInit,
  type ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { PLAY_BUILD } from '../../core/di/tokens';
import { APP_LANGUAGES, I18n, LANGUAGE_NAMES, websiteUrl } from '../../core/i18n/i18n';
import { AppSettings, type TextSize, type Theme } from '../../core/settings/app-settings';
import { KeyboardSettings } from '../keyboard/keyboard-settings';
import { LearnedPanel } from '../learning/learned-panel';
import { PunctuationStore } from '../punctuation/punctuation.store';
import { TranscriberStore } from '../transcriber/transcriber.store';

/**
 * All settings in one place: text, input, speech model and app. Changes apply at once and are
 * remembered; there is nothing to save.
 */
@Component({
  selector: 'app-settings-dialog',
  imports: [LearnedPanel],
  templateUrl: './settings.dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsDialog implements AfterViewInit {
  /** Name of the active speech model, null if none is chosen. */
  readonly modelName = input<string | null>(null);
  readonly closed = output<void>();
  /** Opens the model management (after this dialog has closed). */
  readonly models = output<void>();
  /** Opens the About page (after this dialog has closed). */
  readonly about = output<void>();

  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly settings = inject(AppSettings);
  protected readonly colloquialModes = [
    { value: 'keep', label: 'colloquialKeep' },
    { value: 'offer', label: 'colloquialOffer' },
    { value: 'replace', label: 'colloquialReplace' },
  ] as const;
  protected readonly markingLevels = [
    { value: 'unknown', label: 'markingUnknown', hint: 'markingUnknownHint' },
    { value: 'few', label: 'markingFew', hint: 'markingFewHint' },
  ] as const;
  protected readonly themes: readonly Theme[] = ['system', 'light', 'dark'];
  protected readonly textSizes: readonly TextSize[] = ['normal', 'large', 'larger'];
  protected readonly keyboard = inject(KeyboardSettings);
  protected readonly punctuation = inject(PunctuationStore);
  private readonly store = inject(TranscriberStore);
  /** The Android app asks GitHub; the web app only its own site. */
  protected readonly native = Capacitor.isNativePlatform();
  /** Google Play updates that build: there is nothing to check. */
  protected readonly playBuild = inject(PLAY_BUILD);
  protected readonly privacyUrl = computed(() => websiteUrl(this.i18n.lang(), 'privacy'));
  protected readonly languages = APP_LANGUAGES.map((code) => ({
    code,
    name: LANGUAGE_NAMES[code],
  }));

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly opener = document.activeElement as HTMLElement | null;
  private next: 'models' | 'about' | null = null;

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal?.();
    void this.punctuation.refresh();
  }

  protected async setPunctuation(box: HTMLInputElement): Promise<void> {
    await this.punctuation.setEnabled(box.checked);
    // Still ticked by the user's click where the download failed at once.
    if (this.punctuation.progress() === null) box.checked = this.settings.punctuation();
  }

  /** Through the store: turning Negar on also cleans up the text that is already there. */
  protected setNegar(on: boolean): void {
    this.store.setNegarEnabled(on);
  }

  protected go(next: 'models' | 'about'): void {
    this.next = next;
    this.close();
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    // Without <dialog> support (old WebViews, tests) the close event does not come.
    if (typeof dialog.close === 'function') dialog.close();
    else this.onClose();
  }

  protected onClose(): void {
    const next = this.next;
    this.closed.emit();
    if (next === 'models') this.models.emit();
    else if (next === 'about') this.about.emit();
    else this.opener?.focus();
  }
}
