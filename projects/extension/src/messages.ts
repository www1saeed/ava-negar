/** Messages between the parts of the add-on. */

/** `starting`: the recorder is opening the microphone; no stop yet. */
export type DictationStatus = 'idle' | 'starting' | 'recording' | 'transcribing';

/** Why a dictation failed, so the page and the popup can say what to do. */
export type DictationError = 'no-model' | 'microphone' | 'failed';

/** Content script, popup or recorder page → background. */
export type ToBackground =
  /** Start, or stop and transcribe. From a page the text goes into its field. */
  | {
      readonly type: 'toggle';
      readonly source: 'page' | 'popup' | 'recorder';
      readonly tabId?: number;
    }
  /** A text field in this frame got the focus (the popup inserts there). */
  | { readonly type: 'field-focused' }
  /** The popup inserts its last text into the page. */
  | {
      readonly type: 'insert-last';
      readonly tabId: number;
      readonly text: string;
      readonly addedEnd?: boolean;
    }
  | { readonly type: 'open-options' }
  | { readonly type: 'recorder-ready' };

/**
 * Background → recorder page; it answers with a RecorderReply. The recorder gets the settings
 * with the start: Chrome's offscreen documents have no access to the add-on's storage.
 */
export type ToRecorder =
  | {
      readonly type: 'recorder-start';
      readonly modelId: string | null;
      readonly negar: boolean;
      readonly punctuation: boolean;
    }
  | { readonly type: 'recorder-stop' }
  /** Is a recorder page there, and is it recording? (after the background was restarted) */
  | { readonly type: 'recorder-ping' };

export type RecorderReply =
  | {
      readonly ok: true;
      readonly text?: string;
      /** See RecognizedText. */
      readonly addedEnd?: boolean;
      readonly recording?: boolean;
    }
  | { readonly ok: false; readonly error: DictationError; readonly message: string };

/** Background → content script. */
export type ToContent =
  | { readonly type: 'shortcut' }
  | { readonly type: 'insert'; readonly text: string; readonly addedEnd?: boolean }
  | { readonly type: 'state'; readonly status: DictationStatus }
  | { readonly type: 'failed'; readonly error: DictationError };

/** Kept in storage for the popup (it may be closed while a dictation runs). */
export interface DictationState {
  readonly status: DictationStatus;
  /** The running dictation, so a restarted background can finish it. */
  readonly session?: Session;
  readonly lastText?: string;
  /** See RecognizedText. */
  readonly lastAddedEnd?: boolean;
  readonly lastError?: DictationError;
}

export interface Session {
  readonly source: 'page' | 'popup' | 'recorder';
  readonly tabId?: number;
  readonly frameId?: number;
}

export const STATE_KEY = 'dictation';

export const isMessage = (m: unknown): m is { type: string } =>
  !!m && typeof m === 'object' && typeof (m as { type?: unknown }).type === 'string';
