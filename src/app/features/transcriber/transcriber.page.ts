import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  Injector,
  linkedSignal,
  type OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { I18n } from '../../core/i18n/i18n';
import { FileSaver } from '../../infrastructure/platform/file-saver';
import { ShareService } from '../../infrastructure/platform/share.service';
import { ExportDialog } from '../export/export.dialog';
import { InfoPanel } from '../info/info.panel';
import { CharacterBar } from '../keyboard/character-bar';
import { AppSettings } from '../../core/settings/app-settings';
import { KeyboardSettings } from '../keyboard/keyboard-settings';
import { PersianKeyboard } from '../keyboard/persian-keyboard';
import { FocusWithin } from '../keyboard/focus-within.directive';
import { PersianTyping } from '../keyboard/persian-typing.directive';
import { ModelSettingsPanel } from '../settings/model-settings.panel';
import { SettingsDialog } from '../settings/settings.dialog';
import type { TextRange } from './insertion';
import { ModelSettingsStore } from '../settings/model-settings.store';
import { typeInto } from '../keyboard/text-editing';
import { markPieces } from '../suggestions/marks';
import { SuggestionBar } from '../suggestions/suggestion-bar';
import { type EditorWord, SuggestionsStore } from '../suggestions/suggestions.store';
import { Icon } from '../../shared/icon';
import { Tooltip } from '../../shared/tooltip.directive';
import { CARRY_OVER, UpdateStore } from '../update/update.store';
import { type AvailableUpdate, fillGaps } from '../../core/domain';
import { DraftKeeper, parseDraft } from './draft-keeper';
import { SpokenWords } from './spoken-words';
import { TranscriberStore } from './transcriber.store';

@Component({
  selector: 'app-transcriber',
  imports: [
    ModelSettingsPanel,
    InfoPanel,
    ExportDialog,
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
  providers: [TranscriberStore, ModelSettingsStore, SuggestionsStore, SpokenWords, DraftKeeper],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TranscriberPage implements OnInit {
  protected readonly store = inject(TranscriberStore);
  protected readonly suggestions = inject(SuggestionsStore);
  private readonly spoken = inject(SpokenWords);
  protected readonly updates = inject(UpdateStore);
  private readonly shareService = inject(ShareService);
  private readonly fileSaver = inject(FileSaver);
  protected readonly draft = inject(DraftKeeper);

  protected readonly showDiff = signal(false);
  protected readonly showExport = signal(false);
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
  protected readonly activeModel = computed(
    () => this.settings.rows().find((row) => row.active)?.model,
  );
  /** Blocks model changes in the panel: recording, transcription or a main-screen download. */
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
  /**
   * The word at the cursor, any word (one that looks right can be corrected too): its bar shows
   * while the editor or the bar has the focus.
   */
  protected readonly activeWord = computed(() => {
    const caret = this.caret();
    return caret !== null && this.editorFocused()
      ? this.suggestions.at(this.store.text(), caret)
      : null;
  });
  /** Where the word at the cursor can be heard. */
  protected readonly spokenPlace = computed(() => {
    const word = this.activeWord();
    return word && this.store.spokenAt(word);
  });
  /** The words in doubt that match the current text (not older ranges during an edit). */
  protected readonly reviewWords = computed(() => this.suggestions.uncertainIn(this.store.text()));
  /** Where the word at the cursor stands among the words in doubt (1-based), or null. */
  protected readonly uncertainPosition = computed(() => {
    const word = this.activeWord();
    if (!word || (word.kind !== 'uncertain' && word.kind !== 'unknown' && word.kind !== 'gap'))
      return null;
    const i = this.reviewWords().findIndex((w) => w.start === word.start);
    return i < 0 ? null : i + 1;
  });
  /** The counter on the button and for screen readers: "3 of 7", or the number of words. */
  protected readonly uncertainCounter = computed(() => {
    const n = this.reviewWords().length;
    const at = this.uncertainPosition();
    const num = (v: number) => this.i18n.number(v);
    return at ? this.t().suggestions.position(num(at), num(n)) : num(n);
  });
  protected readonly uncertainLabel = computed(() => {
    const n = this.reviewWords().length;
    if (!n) return '';
    const at = this.uncertainPosition();
    return at
      ? this.t().suggestions.positionLabel(this.i18n.number(at), this.i18n.number(n))
      : this.t().suggestions.count(n, this.i18n.number(n));
  });

  private readonly editor = viewChild.required<ElementRef<HTMLTextAreaElement>>('editor');
  /** Until then the cursor says nothing. */
  private editorUsed = false;

  constructor() {
    this.store.cursor = () => this.cursor();
    this.store.listenForShared();
    // Another app's share loads an open web app again: ask before that ends a recording.
    effect((onCleanup) => {
      if (this.store.recordingStatus() === 'idle' || Capacitor.isNativePlatform()) return;
      const ask = (event: Event) => event.preventDefault();
      window.addEventListener('beforeunload', ask);
      onCleanup(() => window.removeEventListener('beforeunload', ask));
    });
    effect(() => {
      if (this.store.recordingStatus() !== 'idle' || !this.cancelled) return;
      this.cancelled = false;
      this.focusMainButton(); // The Cancel button is gone.
    });
    effect(() => {
      const offer = this.store.cursorOffer();
      if (offer) untracked(() => this.offerCursor(offer));
    });
    // New text after Clear (a finished transcription, typing): no undo that could replace it.
    effect(() => {
      if (this.store.hasText() && untracked(this.toast)?.undo) this.toast.set(null);
    });
    let before = this.store.modelStatus();
    effect((onCleanup) => {
      const status = this.store.modelStatus();
      const arrived = status === 'ready' && before === 'downloading';
      before = status;
      this.readyNotice.set(arrived);
      if (!arrived) return;
      const timer = setTimeout(() => this.readyNotice.set(false), 5000);
      onCleanup(() => clearTimeout(timer));
    });
    // Suggestions follow the text; with them (or Negar) off nothing is marked.
    effect(() => {
      const text = this.store.text();
      const on = this.store.suggestionsEnabled();
      // A new setting changes what is offered and marked.
      this.appSettings.colloquial();
      this.appSettings.marking();
      this.suggestions.learnedTable();
      untracked(() => (on ? this.suggestions.update(text) : this.suggestions.pause()));
    });
    // An offer belongs to the text it was made for: another text may have other places to change.
    effect(() => {
      const text = this.store.text();
      const offered = untracked(this.toast)?.forText;
      if (offered !== undefined && offered !== text) untracked(() => this.dismissToast());
    });
    // A correction just learned: offered for the other places it applies to, never applied unasked.
    effect(() => {
      const offer = this.suggestions.learnedOffer();
      if (offer) untracked(() => this.offerLearned(offer));
    });
    // The bar of a word searches more spellings for it, only now (it is slower than marking).
    effect(() => {
      const word = this.activeWord();
      if (word) untracked(() => void this.suggestions.expand(this.store.text(), word));
    });
    // Re-check the active model after every change in the settings, even when it finishes
    // after the panel was closed.
    effect(() => {
      if (this.settings.revision() > 0) untracked(() => void this.store.init());
    });
  }
  protected readonly toast = signal<{
    message: string;
    undo?: () => boolean;
    /** Offered instead of an undo: done only when the user presses it. */
    action?: { label: string; run: () => void };
    /** The text the action was offered for: it goes once the text changes. */
    forText?: string;
  } | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** Under the main button: what it does now, or why it can do nothing. */
  protected readonly statusLabel = computed(() => {
    const status = this.store.recordingStatus();
    const model = this.store.modelStatus();
    const t = this.t();
    if (status !== 'idle' || model === 'ready') return t.status[status];
    // Started in the settings, perhaps for another model: it goes on after they are closed.
    if (model !== 'downloading' && this.settings.job()) return t.status.model.busy;
    return t.status.model[model];
  });
  /** Minutes and seconds in the digits of the interface language: 3:07. */
  protected readonly recordingTime = computed(() => {
    const seconds = this.store.recording.seconds();
    const [zero, tens] = [this.i18n.number(0), Math.floor((seconds % 60) / 10)];
    const minutes = this.i18n.number(Math.floor(seconds / 60));
    return `${minutes}:${tens ? '' : zero}${this.i18n.number(seconds % 60)}`;
  });
  /** The same for a kept recording. */
  protected readonly confirmDrop = linkedSignal({
    source: () => [this.store.recordingStatus(), this.store.keptRecordings()],
    computation: () => false,
  });
  private readonly injector = inject(Injector);
  private readonly mainButton = viewChild.required<ElementRef<HTMLButtonElement>>('mainButton');
  /** Discard was pressed once: the next press does it. */
  protected readonly confirmDiscard = linkedSignal({
    source: this.store.recordingStatus,
    computation: () => false,
  });

  /** The main button records, or downloads the model while there is none; null: disabled. */
  protected readonly mainAction = computed(() => {
    if (this.store.recordingStatus() === 'recording' || this.store.canRecord()) return 'record';
    const model = this.store.modelStatus();
    const missing = model === 'missing' || model === 'error';
    return missing && this.settings.job() === null ? 'download' : null;
  });
  /** Says for a moment that the model has arrived; at a normal start there is nothing to say. */
  protected readonly readyNotice = signal(false);

  ngOnInit(): void {
    void this.fileSaver.cleanUp();
    // Text carried over an update wins over the stored draft.
    this.takeCarryOver();
    void this.draft.restore();
    // The warm-up loads the model with the hotwords: first the learned ones must be known.
    void this.store.init(this.settings.ready());
    void this.updates.start();
  }

  /** Asks once, on the button itself: a long dictation is not lost to a slip of the finger. */
  protected async discardRecording(): Promise<void> {
    if (!this.confirmDiscard()) {
      this.confirmDiscard.set(true);
      return;
    }
    this.confirmDiscard.set(false);
    await this.store.discardRecording();
    if (!this.store.error()) this.flash(this.t().recording.discarded);
    this.focusMainButton();
  }

  /** As for a running recording: asks once before a dictation is gone for good. */
  protected async dropKeptRecording(): Promise<void> {
    if (!this.confirmDrop()) {
      this.confirmDrop.set(true);
      return;
    }
    this.confirmDrop.set(false);
    await this.store.dropKeptRecording();
    this.flash(this.t().recording.discarded);
    if (!this.store.keptRecordings()) this.focusMainButton();
  }

  private cancelled = false;

  protected cancelTranscription(): void {
    this.cancelled = true;
    this.store.cancelTranscription();
  }

  /** The last words, as much as three short lines hold. */
  protected tail(rawText: string): string {
    const text = fillGaps(rawText);
    return text.length > 120 ? `… ${text.slice(text.indexOf(' ', text.length - 120) + 1)}` : text;
  }

  protected async retryRecording(button: HTMLElement): Promise<void> {
    await this.store.retryRecording();
    if (!this.store.keptRecordings()) this.focusMainButton();
    // It was disabled meanwhile, which can take the focus away.
    else afterNextRender(() => button.focus(), { injector: this.injector });
  }

  /** The pressed button is gone; the main button can be focused once it is enabled again. */
  private focusMainButton(): void {
    afterNextRender(() => this.mainButton().nativeElement.focus(), { injector: this.injector });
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
    // A kept recording is only in memory: the buttons wait until it is text or discarded.
    if (this.busy() || this.store.keptRecordings()) return;
    if (!withoutText && this.store.hasText()) {
      try {
        sessionStorage.setItem(
          CARRY_OVER,
          JSON.stringify({
            text: this.store.text(),
            raw: this.store.rawText(),
            gaps: this.store.openGaps(),
            numbers: this.store.numbers(),
          }),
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
      const draft = parseDraft(saved);
      if (draft?.text || draft?.raw)
        this.store.load(draft.text, draft.raw, draft.gaps, draft.numbers);
    } catch {
      // Nothing to carry over.
    }
  }

  protected onTextInput(event: Event): void {
    const editor = event.target as HTMLTextAreaElement;
    this.store.editText(editor.value);
    // Pasting from a menu, voice input and autocorrect move the cursor without a key or click.
    this.trackCaret(editor);
  }

  /** The cursor or selection, once the editor has been used; read when a dictation arrives. */
  private cursor(): TextRange | null {
    const editor = this.editor().nativeElement;
    if (!this.editorUsed || editor.value !== this.store.text()) return null;
    return { start: editor.selectionStart, end: editor.selectionEnd };
  }

  /** A dictation was added at the end; the cursor or the selection is on offer instead. */
  private offerCursor(offer: NonNullable<ReturnType<TranscriberStore['cursorOffer']>>): void {
    const t = this.t().editor;
    this.flash(t.addedAtEnd, undefined, {
      label: offer.replaces ? t.replaceSelection : t.insertAtCursor,
      run: () => {
        const moved = offer.accept();
        if (!moved) return;
        this.flash(moved.replaced ? t.selectionReplaced : t.inserted, moved.undo);
        const place = () => {
          const editor = this.editor().nativeElement;
          editor.focus();
          editor.setSelectionRange(moved.cursor, moved.cursor);
          this.trackCaret(editor);
        };
        afterNextRender(place, { injector: this.injector });
      },
    });
    this.toast.update((toast) => toast && { ...toast, forText: offer.forText });
  }

  protected trackCaret(editor: HTMLTextAreaElement): void {
    this.editorUsed = true;
    const { selectionStart, selectionEnd } = editor;
    this.caret.set(selectionStart === selectionEnd ? selectionStart : null);
  }

  /** Puts the chosen variant in place of the word, as typing would (Ctrl+Z undoes it). */
  protected pick(editor: HTMLTextAreaElement, word: EditorWord, value: string): void {
    if (editor.value.slice(word.start, word.end) !== word.text) return;
    // Learned like a retyped word, also when the word was not marked.
    this.suggestions.choose(editor.value, word);
    editor.focus();
    editor.setSelectionRange(word.start, word.end);
    // The input event marks the new word as the user's: it is not marked again.
    typeInto(editor, value);
    this.trackCaret(editor);
  }

  /** Plays what was said for the word at the cursor. */
  protected async listen(): Promise<void> {
    const place = this.spokenPlace();
    if (!place) return;
    try {
      await this.spoken.play(place);
    } catch (e) {
      console.warn(e);
      this.flash(this.t().suggestions.listenFailed);
    }
  }

  protected keep(word: EditorWord): void {
    this.suggestions.keep(word);
  }

  /**
   * Puts the cursor at the end of the next (or previous) word in doubt, which opens its bar, and
   * scrolls it into view.
   */
  protected goToUncertain(editor: HTMLTextAreaElement, direction: 1 | -1 = 1): void {
    const from = this.caret() ?? (direction === 1 ? -1 : editor.value.length + 1);
    const word = this.suggestions.nextUncertain(editor.value, from, direction);
    if (!word) return;
    // Focusing again scrolls the textarea to its cursor in every browser.
    editor.blur();
    editor.setSelectionRange(word.end, word.end);
    editor.focus();
    this.trackCaret(editor);
  }

  /**
   * Quick review from the keyboard, as in Negar: Alt+1 … Alt+9 picks a variant, Alt+0
   * plays the word, Alt+↓ and Alt+↑
   * go to the next and previous word in doubt, Esc keeps the word and goes on.
   */
  protected onEditorKey(event: KeyboardEvent, editor: HTMLTextAreaElement): void {
    // An input method is composing: its keys (Esc cancels the composition) are not ours.
    if (event.isComposing) return;
    const word = this.activeWord();
    if (event.altKey && !event.ctrlKey && !event.metaKey) {
      if (/^(?:Digit|Numpad)0$/.test(event.code) && this.spokenPlace()) {
        event.preventDefault();
        void this.listen();
        return;
      }
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
      if (digit && word) {
        const option = word.options[Number(digit[1]) - 1];
        if (option === undefined) return;
        event.preventDefault();
        this.pick(editor, word, option);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (!this.reviewWords().length) return;
        event.preventDefault();
        this.goToUncertain(editor, event.key === 'ArrowDown' ? 1 : -1);
      }
      return;
    }
    if (event.key === 'Escape' && word?.kind && !event.shiftKey) {
      event.preventDefault();
      this.keep(word);
      this.goToUncertain(editor);
    }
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

  /** Offers the learned correction for the other places in the text, if there are any. */
  private offerLearned(offer: { key: string; value: string }): void {
    // As Written language: not while a recording or transcription adds to the text.
    if (!this.store.suggestionsEnabled() || this.busy()) return;
    const text = this.store.text();
    const places = this.suggestions.learnedPlaces(text, offer);
    const n = places.length;
    if (!n) return;
    const t = this.t().editor;
    this.flash(t.learnedElsewhere(offer.key, offer.value, n, this.i18n.number(n)), undefined, {
      label: t.learnedApply,
      run: () => {
        if (this.busy()) return;
        const done = this.store.applyLearned(offer, text, places);
        if (done) this.flash(t.learnedApplied(done.n, this.i18n.number(done.n)), done.undo);
      },
    });
    this.toast.update((toast) => toast && { ...toast, forText: text });
  }

  protected runAction(): void {
    const action = this.toast()?.action;
    clearTimeout(this.toastTimer);
    this.toast.set(null);
    action?.run();
  }

  /** The offer is declined: the text stays as it is. */
  protected dismissToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  protected undo(): void {
    this.toast()?.undo?.();
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  private flash(
    message: string,
    undo?: () => boolean,
    action?: { label: string; run: () => void },
  ): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, undo, action });
    // An offer stays longer: it has to be read before it can be accepted.
    const ms = action ? 10000 : undo ? 6000 : 2000;
    this.toastTimer = setTimeout(() => this.toast.set(null), ms);
  }
}
