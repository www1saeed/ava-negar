import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  type OnInit,
  signal,
  untracked,
} from '@angular/core';
import { APP_LANGUAGES, I18n, LANGUAGE_NAMES } from '../../core/i18n/i18n';
import { ShareService } from '../../infrastructure/platform/share.service';
import { InfoPanel } from '../info/info.panel';
import { CharacterBar } from '../keyboard/character-bar';
import { KeyboardSettings } from '../keyboard/keyboard-settings';
import { PersianKeyboard } from '../keyboard/persian-keyboard';
import { FocusWithin } from '../keyboard/focus-within.directive';
import { PersianTyping } from '../keyboard/persian-typing.directive';
import { ModelSettingsPanel } from '../settings/model-settings.panel';
import { ModelSettingsStore } from '../settings/model-settings.store';
import { TranscriberStore } from './transcriber.store';

@Component({
  selector: 'app-transcriber',
  imports: [
    ModelSettingsPanel,
    InfoPanel,
    PersianKeyboard,
    CharacterBar,
    PersianTyping,
    FocusWithin,
  ],
  templateUrl: './transcriber.page.html',
  providers: [TranscriberStore, ModelSettingsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranscriberPage implements OnInit {
  protected readonly store = inject(TranscriberStore);
  private readonly shareService = inject(ShareService);

  protected readonly showDiff = signal(false);
  protected readonly showSettings = signal(false);
  protected readonly showInfo = signal(false);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly languages = APP_LANGUAGES.map((code) => ({
    code,
    name: LANGUAGE_NAMES[code],
  }));
  protected readonly keyboard = inject(KeyboardSettings);
  protected readonly editorFocused = signal(false);
  /**
   * An input helper needs the room: the desktop keyboard is open, or the user is editing on a touch
   * device (system keyboard and character bar). The action bar then stops floating and the editor
   * gets shorter.
   */
  protected readonly keyboardOpen = computed(() =>
    this.keyboard.mode() === 'keyboard' ? this.keyboard.keyboardVisible() : this.editorFocused(),
  );
  protected readonly settings = inject(ModelSettingsStore);
  /** Blocks model changes in the panel: recording, transcription or a main-screen download. */
  protected readonly busy = computed(
    () =>
      this.store.recordingStatus() !== 'idle' ||
      this.store.pendingAction() !== null ||
      this.store.modelStatus() === 'downloading',
  );

  constructor() {
    // Re-check the active model after every change in the settings, even when it finishes
    // after the panel was closed.
    effect(() => {
      if (this.settings.revision() > 0) untracked(() => void this.store.init());
    });
  }
  protected readonly toast = signal<string | null>(null);
  protected readonly statusLabel = computed(() => this.t().status[this.store.recordingStatus()]);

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
    this.flash(this.t().actions.copied);
  }

  protected async share(): Promise<void> {
    const shared = await this.shareService.share(this.store.text());
    if (!shared) this.flash(this.t().actions.shareUnavailable);
  }

  protected closeSettings(): void {
    this.showSettings.set(false);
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
