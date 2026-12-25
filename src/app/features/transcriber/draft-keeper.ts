import {
  DestroyRef,
  DOCUMENT,
  effect,
  inject,
  Injectable,
  InjectionToken,
  signal,
} from '@angular/core';
import { deviceDraftStorage, type DraftStorage } from '../../infrastructure/platform/draft-storage';
import type { NumberPlace } from '../suggestions/suggestions.store';
import { TranscriberStore } from './transcriber.store';

export const DRAFT_STORAGE = new InjectionToken<DraftStorage>('DRAFT_STORAGE', {
  providedIn: 'root',
  factory: deviceDraftStorage,
});

/** The editor text as it is stored: with the raw text and the places of the open gaps. */
export interface Draft {
  readonly text: string;
  readonly raw: string;
  readonly gaps: readonly number[];
  /** Numbers written in digits, with their words; left out when there are none. */
  readonly numbers?: readonly NumberPlace[];
}

const isNumberPlace = (n: unknown): n is NumberPlace =>
  Array.isArray(n) && Number.isInteger(n[0]) && Number.isInteger(n[1]) && typeof n[2] === 'string';

/** Reads a stored draft; null when there is none or it is not readable. */
export function parseDraft(stored: string | null): Draft | null {
  if (!stored) return null;
  try {
    const { text, raw, gaps, numbers } = JSON.parse(stored) as Record<string, unknown>;
    return {
      text: typeof text === 'string' ? text : '',
      raw: typeof raw === 'string' ? raw : '',
      gaps: Array.isArray(gaps) ? gaps.filter((g): g is number => typeof g === 'number') : [],
      ...(Array.isArray(numbers) ? { numbers: numbers.filter(isNumberPlace) } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * Keeps the editor text on the device, so a reload or an app the system ended does not lose it.
 * Saves at most every half second and when the app goes to the background; an emptied editor
 * removes the draft at once.
 */
@Injectable()
export class DraftKeeper {
  private readonly store = inject(TranscriberStore);
  private readonly storage = inject(DRAFT_STORAGE);
  private readonly document = inject(DOCUMENT);
  /**
   * The stored draft was read, or there is none. Before, the editor takes no typing, and nothing is
   * written: the empty editor would remove the draft.
   */
  readonly ready = signal(false);
  /** What the storage holds, as far as known; null for no draft. */
  private stored: string | null = null;
  /** The editor held text since the last removal, so a (partly written) draft may be stored. */
  private mayHold = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      if (!this.ready()) return;
      if (!this.current()) return this.flush();
      this.mayHold = true;
      // Not started again by each key: the text is also saved during long typing.
      this.timer ??= setTimeout(() => this.flush(), 500);
    });
    const save = () => this.flush();
    const saveHidden = () => {
      if (this.document.visibilityState === 'hidden') this.flush();
    };
    const window = this.document.defaultView;
    this.document.addEventListener('visibilitychange', saveHidden);
    window?.addEventListener('pagehide', save);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.document.removeEventListener('visibilitychange', saveHidden);
      window?.removeEventListener('pagehide', save);
    });
  }

  /** Brings the stored draft back, unless the editor already has text, and starts saving. */
  async restore(): Promise<void> {
    const stored = await this.storage.load().catch(() => null);
    this.stored = stored;
    const draft = parseDraft(stored);
    if (draft && !this.store.text() && !this.store.rawText()) {
      this.store.load(draft.text, draft.raw, draft.gaps, draft.numbers);
    }
    this.ready.set(true);
  }

  /** The draft to store; null for an empty editor. */
  private current(): Draft | null {
    const text = this.store.text();
    const raw = this.store.rawText();
    const gaps = this.store.openGaps();
    const numbers = this.store.numbers();
    return text.trim() ? { text, raw, gaps, ...(numbers.length ? { numbers } : {}) } : null;
  }

  private flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.ready()) return;
    const draft = this.current();
    const next = draft && JSON.stringify(draft);
    if (next === null ? !this.mayHold : next === this.stored) return;
    const before = this.stored;
    this.stored = next;
    this.mayHold = next !== null;
    (next === null ? this.storage.remove() : this.storage.save(next)).catch((e: unknown) => {
      // Storage full or blocked: the editor works on, and the next change tries again.
      console.warn('The draft could not be stored', e);
      if (this.stored === next) this.stored = before;
      this.mayHold = true;
    });
  }
}
