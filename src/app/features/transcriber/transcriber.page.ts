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
import { I18n } from '../../core/i18n/i18n';
import { ShareService } from '../../infrastructure/platform/share.service';
import { InfoPanel } from '../info/info.panel';
import { CharacterBar } from '../keyboard/character-bar';
import { AppSettings } from '../../core/settings/app-settings';
import { KeyboardSettings } from '../keyboard/keyboard-settings';
import { PersianKeyboard } from '../keyboard/persian-keyboard';
import { FocusWithin } from '../keyboard/focus-within.directive';
import { PersianTyping } from '../keyboard/persian-typing.directive';
import { ModelSettingsPanel } from '../settings/model-settings.panel';
import { SettingsDialog } from '../settings/settings.dialog';
import { ModelSettingsStore } from '../settings/model-settings.store';
import { typeInto } from '../keyboard/text-editing';
import { markPieces } from '../suggestions/marks';
import { SuggestionBar } from '../suggestions/suggestion-bar';
import { type EditorWord, SuggestionsStore } from '../suggestions/suggestions.store';
import { Icon } from '../../shared/icon';
import { Tooltip } from '../../shared/tooltip.directive';
import { CARRY_OVER, UpdateStore } from '../update/update.store';
import type { AvailableUpdate } from '../../core/domain';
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
    SuggestionBar,
    Icon,
    Tooltip,
    SettingsDialog,
  ],
  templateUrl: './transcriber.page.html',
  providers: [TranscriberStore, ModelSettingsStore, SuggestionsStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranscriberPage implements OnInit {
  protected readonly store = inject(TranscriberStore);
  protected readonly suggestions = inject(SuggestionsStore);
  protected readonly updates = inject(UpdateStore);
  private readonly shareService = inject(ShareService);

  protected readonly showDiff = signal(false);
  protected readonly showSettings = signal(false);
  protected readonly showInfo = signal(false);
  protected readonly showPrefs = signal(false);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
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
  protected readonly appSettings = inject(AppSettings);
  /** Blocks model changes in the panel: recording, transcription or a main-screen download. */
  protected readonly activeModelName = computed(
    () => this.settings.rows().find((r) => r.active)?.model.name ?? null,
  );
  protected readonly busy = computed(
    () =>
      this.store.recordingStatus() !== 'idle' ||
      this.store.pendingAction() !== null ||
      this.store.modelStatus() === 'downloading',
  );

  /** Cursor position in the editor; null while text is selected. */
  private readonly caret = signal<number | null>(null);
  protected readonly markPieces = computed(() =>
    markPieces(this.store.text(), this.suggestions.words()),
  );
  /** The word at the cursor, when it has variants: its bar shows while the editor has the focus. */
  protected readonly activeWord = computed(() => {
    const caret = this.caret();
    return caret !== null && this.editorFocused()
      ? this.suggestions.at(this.store.text(), caret)
      : null;
  });
  protected readonly uncertainLabel = computed(() => {
    const n = this.suggestions.uncertainCount();
    return n ? this.t().suggestions.count(n, this.i18n.number(n)) : '';
  });

  constructor() {
    // New text after Clear (a finished transcription, typing): no undo that could replace it.
    effect(() => {
      if (this.store.hasText() && untracked(this.toast)?.undo) this.toast.set(null);
    });
    // Suggestions follow the text; with them (or Negar) off nothing is marked.
    effect(() => {
      const text = this.store.text();
      const on = this.store.suggestionsEnabled();
      this.appSettings.colloquial(); // A new setting changes what is offered.
      untracked(() => (on ? this.suggestions.update(text) : this.suggestions.pause()));
    });
    // Re-check the active model after every change in the settings, even when it finishes
    // after the panel was closed.
    effect(() => {
      if (this.settings.revision() > 0) untracked(() => void this.store.init());
    });
  }
  protected readonly toast = signal<{ message: string; undo?: () => boolean } | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  protected readonly statusLabel = computed(() => this.t().status[this.store.recordingStatus()]);

  ngOnInit(): void {
    this.takeCarryOver();
    void this.store.init();
    void this.updates.start();
  }

  /** Android: open the release page. Web: switch to the new version; the text comes along. */
  protected async applyUpdate(update: AvailableUpdate): Promise<void> {
    if (update.action === 'open') {
      if (update.url) window.open(update.url, '_blank', 'noopener');
      this.updates.dismiss();
      return;
    }
    this.reload();
  }

  /** The text could not be stored for the reload: the user copies it or reloads without it. */
  protected readonly carryFailed = signal(false);

  /**
   * Reloads into the new version, with the editor text. Never while recording or converting (the
   * buttons are disabled then). If the text cannot be stored, the page stays and says so, unless
   * the user confirmed to reload without it.
   */
  protected reload(withoutText = false): void {
    if (this.busy()) return;
    if (!withoutText && this.store.hasText()) {
      try {
        sessionStorage.setItem(
          CARRY_OVER,
          JSON.stringify({ text: this.store.text(), raw: this.store.rawText() }),
        );
      } catch {
        this.carryFailed.set(true);
        return;
      }
    }
    void this.updates.activate().finally(() => location.reload());
  }

  private takeCarryOver(): void {
    try {
      const saved = sessionStorage.getItem(CARRY_OVER);
      if (!saved) return;
      sessionStorage.removeItem(CARRY_OVER);
      const { text, raw } = JSON.parse(saved) as { text?: string; raw?: string };
      if (text || raw) this.store.load(text ?? '', raw ?? '');
    } catch {
      // Nothing to carry over.
    }
  }

  protected onTextInput(event: Event): void {
    this.store.editText((event.target as HTMLTextAreaElement).value);
  }

  protected trackCaret(editor: HTMLTextAreaElement): void {
    const { selectionStart, selectionEnd } = editor;
    this.caret.set(selectionStart === selectionEnd ? selectionStart : null);
  }

  /** Puts the chosen variant in place of the word, as typing would (Ctrl+Z undoes it). */
  protected pick(editor: HTMLTextAreaElement, word: EditorWord, value: string): void {
    if (editor.value.slice(word.start, word.end) !== word.text) return;
    editor.setSelectionRange(word.start, word.end);
    // The input event marks the new word as the user's: it is not marked again.
    typeInto(editor, value);
    this.trackCaret(editor);
  }

  protected keep(word: EditorWord): void {
    this.suggestions.keep(word);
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

  /** All colloquial words in written form at once, with an undo for a few seconds. */
  protected async toWritten(): Promise<void> {
    const n = this.suggestions.colloquialCount();
    const undo = await this.store.toWritten();
    if (undo) this.flash(this.t().editor.writtenDone(this.i18n.number(n)), undo);
  }

  /** Clears at once and offers an undo for a few seconds, instead of asking first. */
  protected clear(): void {
    const restore = this.store.clear();
    this.showDiff.set(false);
    this.flash(this.t().actions.cleared, restore);
  }

  protected undo(): void {
    this.toast()?.undo?.();
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  private flash(message: string, undo?: () => boolean): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, undo });
    this.toastTimer = setTimeout(() => this.toast.set(null), undo ? 6000 : 2000);
  }
}
