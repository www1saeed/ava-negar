import { computed, effect, inject, Injectable, PendingTasks, signal } from '@angular/core';
import { AUDIO_FILE_PICKER, SPEECH_TO_TEXT_ENGINE, TEXT_NORMALIZER } from '../../core/di/tokens';
import {
  breakAtPauses,
  fillGaps,
  GAP_SLOT,
  isDownloadCancelled,
  type PickedAudioFile,
  RECOGNIZER_GAP,
  SpeechError,
  type TranscriptionOptions,
  type TranscriptionProgress,
  type TranscriptionResult,
  type WordTime,
  type SpokenAudio,
} from '../../core/domain';
import { PunctuationStore } from '../punctuation/punctuation.store';
import { AppSettings } from '../../core/settings/app-settings';
import {
  type NumberPlace,
  type Correction,
  SuggestionsStore,
  type WordPlace,
} from '../suggestions/suggestions.store';
import { RecordingMonitor } from './recording-monitor';
import {
  isWithinSentence,
  insertAt,
  insertAtEnd,
  type Insertion,
  insertionPoint,
  rawPosition,
  type TextRange,
} from './insertion';
import { type SpokenPlace, SpokenWords } from './spoken-words';
import { diffWords } from './word-diff';

export type ModelStatus = 'checking' | 'missing' | 'downloading' | 'ready' | 'error';
export type RecordingStatus = 'idle' | 'recording' | 'transcribing';

/** A dictation on its way into the text. */
interface Piece {
  readonly segment: string;
  readonly shown: string;
  /** `shown` has added punctuation marks. */
  readonly marked: boolean;
  readonly correction: Correction | null;
  readonly gaps: readonly number[];
  readonly words?: readonly (WordTime | null)[];
  readonly audio?: SpokenAudio;
}

/** State and use cases of the transcriber screen. Signals only, no RxJS. */
@Injectable()
export class TranscriberStore {
  private readonly engine = inject(SPEECH_TO_TEXT_ENGINE);
  private readonly normalizer = inject(TEXT_NORMALIZER);
  private readonly punctuation = inject(PunctuationStore);
  private readonly picker = inject(AUDIO_FILE_PICKER);
  private readonly pendingTasks = inject(PendingTasks);
  /** Word suggestions, where the screen provides them. */
  private readonly suggestions = inject(SuggestionsStore, { optional: true });
  /** When the words were spoken, and their audio, where the screen provides it. */
  private readonly spoken = inject(SpokenWords, { optional: true });

  readonly modelStatus = signal<ModelStatus>('checking');
  readonly downloadPercent = signal(0);
  /** A cancel of the running download was asked for and has not ended it yet. */
  readonly cancellingDownload = signal(false);
  private download: AbortController | null = null;
  /** Time and level of the running recording. */
  readonly recording = new RecordingMonitor();
  /** How many recordings could not be converted and can be tried again. */
  readonly keptRecordings = signal(0);
  /** Kept recordings are offered again after a restart. */
  readonly recordingsOutliveApp = !!this.engine.restoreRecordings;
  readonly recordingStatus = signal<RecordingStatus>('idle');
  private readonly settings = inject(AppSettings);
  /** Clean up new text with Negar (a remembered setting). */
  readonly negarEnabled = this.settings.negar.asReadonly();
  /** Word suggestions: on, and Negar on too. */
  readonly suggestionsEnabled = computed(() => this.negarEnabled() && this.settings.suggestions());
  readonly error = signal<string | null>(null);
  /** Name of the audio file being transcribed, null for microphone input. */
  readonly transcribingFile = signal<string | null>(null);
  /** Longer audio: the text so far. Null before the first piece is done, so for all short audio. */
  readonly progress = signal<TranscriptionProgress | null>(null);
  /** Something is being converted that {@link cancelTranscription} can stop. */
  readonly cancellable = signal(false);
  readonly cancelling = signal(false);
  private transcription: AbortController | null = null;
  /**
   * An action that has started but not changed `recordingStatus` yet: the file picker is open,
   * or the microphone is starting. Blocks the other entry points so their `finally` blocks
   * cannot reset a status they did not set.
   */
  readonly pendingAction = signal<'picking' | 'starting' | 'discarding' | null>(null);

  /** Everything the recognizer produced, unchanged. */
  readonly rawText = signal('');
  /** What the user sees and edits. */
  readonly text = signal('');

  /** Set by the page: the cursor or selection in the editor, null if it was never used. */
  cursor: () => TextRange | null = () => null;
  /**
   * The last dictation was added at the end while the cursor was elsewhere. It goes there only when
   * the user says so: a cursor may be left from correcting a word, a selection from copying.
   */
  readonly cursorOffer = signal<{
    /** The offer is for this text; it ends with the next change. */
    readonly forText: string;
    /** There is a selection, which the dictation would replace. */
    readonly replaces: boolean;
    /** Moves it: the new cursor position and the way back, or null if the text has changed. */
    readonly accept: () => { cursor: number; replaced: boolean; undo: () => boolean } | null;
  } | null>(null);

  /** What changed from the recognizer's text to the editor's: cleanup, corrections, edits. */
  readonly diff = computed(() => diffWords(this.rawText(), this.text()));
  readonly canRecord = computed(
    () =>
      this.modelStatus() === 'ready' &&
      this.recordingStatus() === 'idle' &&
      this.pendingAction() === null,
  );
  readonly canTranscribeFile = this.canRecord;
  readonly hasText = computed(() => this.text().trim().length > 0);

  constructor() {
    // Turned off: the audio goes at once.
    effect(() => {
      if (!this.settings.listen()) this.spoken?.releaseAudio();
    });
  }

  /** The words with their times, for subtitles; null unless all come from one recording or file. */
  readonly timedText = computed(() => this.spoken?.timed(this.rawText(), this.text()) ?? null);

  /** Where this word can be heard; null while the microphone would hear it too. */
  spokenAt(word: TextRange): SpokenPlace | null {
    if (this.recordingStatus() === 'recording' || this.pendingAction() === 'starting') return null;
    return this.spoken?.find(this.rawText(), this.text(), word) ?? null;
  }

  /** (Re)checks the active model. A running download re-checks itself when it ends. */
  /** `before` must settle first: what the model's first load (the warm-up) depends on. */
  async init(before?: Promise<void>): Promise<void> {
    if (this.modelStatus() === 'downloading') return;
    // A pending task, so the app only counts as stable once the model status is known.
    const done = this.pendingTasks.add();
    try {
      await before;
      await this.engine.restoreRecordings?.();
      this.keptRecordings.set(this.engine.keptRecordings());
      this.modelStatus.set((await this.engine.isModelDownloaded()) ? 'ready' : 'missing');
    } catch (e) {
      this.fail(e);
    } finally {
      done();
    }
  }

  async downloadModel(): Promise<void> {
    if (this.download) return;
    const download = (this.download = new AbortController());
    this.error.set(null);
    this.downloadPercent.set(0);
    this.modelStatus.set('downloading');
    try {
      await this.engine.downloadModel(
        (p) => this.downloadPercent.set(Math.round(p)),
        download.signal,
      );
    } catch (e) {
      if (!isDownloadCancelled(e)) {
        this.fail(e);
        return;
      }
    } finally {
      this.download = null;
      this.cancellingDownload.set(false);
    }
    // The active model may have changed meanwhile: ask again instead of assuming "ready".
    try {
      this.modelStatus.set((await this.engine.isModelDownloaded()) ? 'ready' : 'missing');
    } catch (e) {
      this.fail(e);
    }
  }

  /** Stops the running download; the model is then not on the device, and that is no error. */
  cancelDownload(): void {
    if (!this.download || this.cancellingDownload()) return;
    this.cancellingDownload.set(true);
    this.download.abort();
  }

  async toggleRecording(): Promise<void> {
    if (this.recordingStatus() === 'recording') {
      await this.stop();
    } else if (this.canRecord()) {
      await this.start();
    }
  }

  /** Shared from other apps. Only offered: any app can send something without the user. */
  readonly sharedFiles = signal<readonly PickedAudioFile[]>([]);

  listenForShared(): void {
    this.picker.onShared?.(
      (file) => this.sharedFiles.update((files) => [...files, file]),
      (e) => this.fail(e, false),
    );
  }

  dismissShared(): void {
    this.sharedFiles()[0]?.release?.();
    this.sharedFiles.update((files) => files.slice(1));
  }

  /** Appends the transcription of the file that has waited longest. */
  async transcribeShared(): Promise<void> {
    const [file] = this.sharedFiles();
    if (!file || !this.canTranscribeFile()) return;
    this.sharedFiles.update((files) => files.slice(1));
    await this.transcribePicked(async () => file);
    // Also after an error or a cancel: it is still in the other app. Only if the page ends first, it
    // is offered again.
    file.release?.();
  }

  /** Lets the user choose an audio file and appends its transcription. */
  transcribeFile(): Promise<void> {
    return this.transcribePicked(() => this.picker.pickAudioFile());
  }

  private async transcribePicked(pick: () => Promise<PickedAudioFile | null>): Promise<void> {
    if (!this.canTranscribeFile()) return;
    this.error.set(null);
    // Claimed before the first await: no second pick or recording can start meanwhile.
    this.pendingAction.set('picking');
    let transcribing = false;
    try {
      const file = await pick();
      if (!file) return;
      this.recordingStatus.set('transcribing');
      this.transcribingFile.set(file.name);
      this.pendingAction.set(null);
      transcribing = true;
      await this.convertFile(file);
    } catch (e) {
      this.fail(e, false);
    } finally {
      this.pendingAction.set(null);
      // Only undo what this call set.
      if (transcribing) {
        this.transcribingFile.set(null);
        this.recordingStatus.set('idle');
      }
    }
  }

  /** What was recognized before a cancel or an error stays: the file is there to try again. */
  private async convertFile(file: PickedAudioFile): Promise<void> {
    const watch = this.watchTranscription();
    try {
      const { rawText, words, audio } = await this.engine.transcribeAudioFile(file.uri, watch);
      this.endTranscription();
      await this.append(rawText, words, audio);
    } catch (e) {
      const partial = this.progress();
      this.endTranscription();
      if (partial?.rawText) await this.append(partial.rawText, partial.words);
      if (!watch.signal.aborted) throw e;
    }
  }

  /** Stops converting. A recording is kept whole and offered again, a file leaves its text so far. */
  cancelTranscription(): void {
    if (!this.transcription) return;
    this.cancelling.set(true);
    this.transcription.abort();
  }

  private watchTranscription() {
    this.transcription = new AbortController();
    this.cancellable.set(true);
    return {
      signal: this.transcription.signal,
      keepAudio: !!this.spoken && this.settings.listen(),
      onProgress: (progress: TranscriptionProgress) => this.progress.set(progress),
    };
  }

  private endTranscription(): void {
    this.transcription = null;
    this.progress.set(null);
    this.cancellable.set(false);
    this.cancelling.set(false);
  }

  private async convertRecording(
    convert: (options: TranscriptionOptions) => Promise<TranscriptionResult>,
  ): Promise<void> {
    const watch = this.watchTranscription();
    try {
      const result = await convert(watch);
      this.endTranscription();
      await this.appendRecording(result);
    } catch (e) {
      this.endTranscription();
      if (!watch.signal.aborted) this.fail(e, false);
    } finally {
      this.keptRecordings.set(this.engine.keptRecordings());
      this.recordingStatus.set('idle');
    }
  }

  setNegarEnabled(enabled: boolean): void {
    this.settings.setNegar(enabled);
    // Normalizing is idempotent, so applying it to edited text keeps the edits.
    if (enabled) this.setText(this.normalizer.normalize(this.text()), false);
  }

  /**
   * Puts back text carried over a reload (e.g. into a new app version), with the gaps still open
   * in it. Only places that still hold a gap are taken, never an ellipsis in general.
   */
  load(
    text: string,
    rawText: string,
    gaps: readonly number[] = [],
    numbers: readonly NumberPlace[] = [],
  ): void {
    this.rawText.set(rawText);
    this.setText(text, false);
    const open = gaps.filter(
      (at) => Number.isInteger(at) && text.slice(at, at + RECOGNIZER_GAP.length) === RECOGNIZER_GAP,
    );
    this.suggestions?.placeGaps(open, 0);
    this.suggestions?.placeNumbers(
      numbers.filter(([start, end]) => /^[۰-۹][^\n]*$/u.test(text.slice(start, end))),
    );
  }

  /** Numbers in digits that can go back to their words (for a reload). */
  numbers(): readonly NumberPlace[] {
    return this.suggestions?.numbersIn(this.text()) ?? [];
  }

  /** Where the gaps not yet filled in or kept stand in the editor text (for a reload). */
  openGaps(): readonly number[] {
    return this.suggestions?.openGaps(this.text()) ?? [];
  }

  /** The user edited the text in the editor. */
  editText(text: string): void {
    this.setText(text, true);
    if (!text.trim()) this.spoken?.releaseAudio();
  }

  /**
   * Empties the editor and returns a function that brings the text back, with its corrections and
   * kept words (for an undo right after). Once new text came in or was typed, the undo does
   * nothing (returns false), so it never overwrites it.
   */
  clear(): () => boolean {
    const raw = this.rawText();
    const text = this.text();
    this.rawText.set('');
    this.text.set('');
    // The audio not for the undo either: cleared means gone.
    const spoken = this.spoken?.snapshot();
    this.spoken?.clear();
    this.error.set(null);
    const restoreSuggestions = this.suggestions?.reset();
    return () => {
      if (this.rawText() || this.text()) return false;
      this.rawText.set(raw);
      this.text.set(text);
      if (spoken) this.spoken?.restore(spoken);
      restoreSuggestions?.();
      return true;
    };
  }

  /**
   * Converts the whole text to written language and returns an undo (null when nothing changed).
   * The undo only works while the text is still the converted one.
   */
  async toWritten(): Promise<(() => boolean) | null> {
    const suggestions = this.suggestions;
    if (!suggestions || !this.suggestionsEnabled()) return null;
    const before = this.text();
    const spans = suggestions.snapshot();
    const conversion = await suggestions.written(before);
    // Typed or dictated meanwhile: the conversion belongs to older text.
    if (!conversion || this.text() !== before) return null;
    this.text.set(conversion.text);
    suggestions.restore(conversion.spans);
    return () => {
      if (this.text() !== conversion.text) return false;
      this.text.set(before);
      suggestions.restore(spans);
      return true;
    };
  }

  /**
   * A learned correction at the other places it applies, if the user accepts it (offered by the
   * suggestions) for this text. Returns an undo while the text stays as changed, or null when nothing
   * changed: also when the text or the eligible places differ from what was offered.
   */
  applyLearned(
    offer: { key: string; value: string },
    offeredFor: string,
    offeredPlaces: readonly WordPlace[],
  ): { n: number; undo: () => boolean } | null {
    const suggestions = this.suggestions;
    if (!suggestions || !this.suggestionsEnabled() || this.text() !== offeredFor) return null;
    const before = this.text();
    const spans = suggestions.snapshot();
    const change = suggestions.applyLearned(before, offer, offeredPlaces);
    if (!change) return null;
    this.text.set(change.text);
    suggestions.restore(change.spans);
    return {
      n: offeredPlaces.length,
      undo: () => {
        if (this.text() !== change.text) return false;
        this.text.set(before);
        suggestions.restore(spans);
        return true;
      },
    };
  }

  private async start(): Promise<void> {
    this.error.set(null);
    this.spoken?.stop();
    this.pendingAction.set('starting');
    try {
      let interrupted = false;
      await this.engine.startRecording(
        (rms) => this.recording.report(rms),
        // Do not let the user talk to a dead microphone: what is there becomes text at once.
        () => {
          interrupted = true;
          if (this.recordingStatus() === 'recording') void this.stop();
        },
      );
      this.recordingStatus.set('recording');
      this.recording.start();
      if (interrupted) void this.stop(); // It came before the start was through.
    } catch (e) {
      this.fail(e, false);
    } finally {
      this.pendingAction.set(null);
    }
  }

  /** Ends the recording without converting it. */
  async discardRecording(): Promise<void> {
    if (this.recordingStatus() !== 'recording') return;
    this.recording.stop();
    // Not "recording" any more, so a second press or a stop meanwhile does nothing.
    this.pendingAction.set('discarding');
    this.recordingStatus.set('idle');
    try {
      await this.engine.discardRecording();
    } catch (e) {
      this.fail(e, false);
    } finally {
      this.pendingAction.set(null);
    }
  }

  private async stop(): Promise<void> {
    this.recording.stop();
    this.recordingStatus.set('transcribing');
    await this.convertRecording((options) => this.engine.stopAndTranscribe(options));
  }

  /** Tries the oldest kept recording again, e.g. after other apps were closed or with another model. */
  async retryRecording(): Promise<void> {
    if (!this.canRecord() || !this.keptRecordings()) return;
    this.error.set(null);
    this.recordingStatus.set('transcribing');
    await this.convertRecording((options) => this.engine.transcribeKeptRecording(options));
  }

  async dropKeptRecording(): Promise<void> {
    if (this.recordingStatus() === 'transcribing') return;
    this.error.set(null);
    await this.engine.dropKeptRecording().catch((e: unknown) => console.warn(e));
    this.keptRecordings.set(this.engine.keptRecordings());
  }

  private async appendRecording(result: TranscriptionResult): Promise<void> {
    await this.append(result.rawText, result.words, result.audio);
    if (result.interrupted) this.fail(new SpeechError('RECORDING_CUT'), false);
  }

  private async append(
    segment: string,
    words?: readonly (WordTime | null)[],
    heard?: SpokenAudio,
  ): Promise<void> {
    if (!segment.trim()) {
      heard?.release();
      // Without a word the screen would look as if nothing had happened.
      this.fail(new SpeechError('NO_SPEECH'), false);
      return;
    }
    // The recognizer's <unk> becomes a gap to fill in (often a number). It goes through cleanup as
    // GAP_SLOT, so an ellipsis the recognizer wrote is no gap.
    // The recognizer's text itself stays without the paragraphs and the added marks.
    const broken = this.settings.paragraphs() ? breakAtPauses(segment, words) : segment;
    const plain = fillGaps(broken, GAP_SLOT).replace(/ *\n */gu, '\n');
    const spoken = await this.punctuation.punctuate(plain);
    let shown = spoken;
    let correction: Correction | null = null;
    if (this.negarEnabled()) {
      shown = this.normalizer.normalize(shown);
      // The most likely spellings (موزوع → موضوع); the original stays one tap away.
      if (this.suggestions && this.suggestionsEnabled()) {
        correction = await this.suggestions.correct(shown);
        shown = correction.text;
      }
      // Negar turned off meanwhile: the recognizer's text, as with Negar off from the start.
      if (!this.negarEnabled()) {
        shown = spoken;
        correction = null;
      } else if (correction && !this.suggestionsEnabled()) {
        shown = this.normalizer.normalize(spoken);
        correction = null;
      }
    }
    const gaps: number[] = [];
    for (let at = shown.indexOf(GAP_SLOT); at >= 0; at = shown.indexOf(GAP_SLOT, at + 1))
      gaps.push(at);
    shown = shown.replaceAll(GAP_SLOT, RECOGNIZER_GAP);
    // Turned off meanwhile, or nothing to find in it (Whisper gives no times).
    const audio = this.settings.listen() && words?.some(Boolean) ? heard : undefined;
    if (!audio) heard?.release();
    // Read before the text changes, which puts the cursor of a textarea at its end.
    const point = insertionPoint(this.text(), this.cursor());
    const before = { raw: this.rawText(), text: this.text(), spoken: this.spoken?.snapshot() };
    const marked = spoken !== plain;
    const piece: Piece = { segment, shown, marked, correction, gaps, words, audio };
    const appended = this.insert(piece, null);
    if (!point) return;
    /** From one place to the other, as long as nobody has changed the text. */
    const move = (from: string, spans: Spans, to: TextRange | null): Insertion | null => {
      if (this.text() !== from) return null;
      this.rawText.set(before.raw);
      this.text.set(before.text);
      if (before.spoken) this.spoken?.restore(before.spoken);
      if (spans) this.suggestions?.restore(spans);
      return this.insert(piece, to);
    };
    type Spans = ReturnType<SuggestionsStore['snapshot']> | undefined;
    const replaces = point.start !== point.end;
    this.cursorOffer.set({
      forText: appended.text,
      replaces,
      accept: () => {
        // The user may have tapped another place in the text before the dictation since.
        const now = insertionPoint(this.text(), this.cursor());
        const inText = now && now.end <= before.text.length;
        // Only a selection the offer named is replaced; one made since is a place to insert behind.
        const place = replaces ? now : now && { start: now.end, end: now.end };
        const to = inText && place ? place : point;
        // As they are now, as a word may have been kept meanwhile; without those of the new piece.
        const spans = this.suggestions?.snapshot().filter((s) => s.end <= before.text.length);
        const moved = move(appended.text, spans, to);
        return (
          moved && {
            cursor: moved.at.end,
            replaced: to.start !== to.end,
            undo: () => move(moved.text, spans, null) !== null,
          }
        );
      },
    });
  }

  /** Puts a dictation at `point`, or at the end for null, with its corrections and gaps. */
  private insert(piece: Piece, point: TextRange | null): Insertion {
    const { segment, marked, correction, gaps, words, audio } = piece;
    const [raw, text] = [this.rawText(), this.text()];
    // Within a sentence the added mark at the end would cut it in two.
    const shown =
      marked && point && isWithinSentence(text, point)
        ? piece.shown.replace(/[.،؟]$/u, '')
        : piece.shown;
    const result = point ? insertAt(text, shown, point) : insertAtEnd(text, shown);
    const at = point ? rawPosition(raw, text, point.end) : raw.length;
    this.spoken?.insert(raw, at, segment, words, audio);
    if (point) {
      this.rawText.set(insertAt(raw, segment, { start: at, end: at }).text);
    } else {
      this.rawText.set(insertAtEnd(raw, segment).text);
    }
    this.setText(result.text, false);
    if (correction) this.suggestions?.place(correction, result.at.start);
    // Kept with suggestions off too: they show once suggestions are on again.
    if (gaps.length) this.suggestions?.placeGaps(gaps, result.at.start);
    return result;
  }

  private setText(text: string, byUser: boolean): void {
    this.suggestions?.edited(this.text(), text, byUser);
    this.text.set(text);
  }

  private fail(e: unknown, modelError = true): void {
    // The screen shows a text for the user; the technical detail helps with a bug report.
    console.warn(e);
    this.error.set(e instanceof Error ? e.message : String(e));
    if (modelError) this.modelStatus.set('error');
  }
}
