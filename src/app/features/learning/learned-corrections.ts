import { computed, inject, Injectable, InjectionToken, signal } from '@angular/core';
import { learnedId, type LearnedTable, learnedValue } from '../../core/domain';
import { groupEntries } from './learned-list';
import {
  capacitorPreferences,
  type KeyValueStore,
} from '../../infrastructure/platform/key-value-store';

export const LEARNED_PREFS = new InjectionToken<KeyValueStore>('LEARNED_PREFS', {
  providedIn: 'root',
  factory: () => capacitorPreferences,
});

/** One learned correction, in Negar's format (so both apps can share them). */
export interface CorrectionEntry {
  /** The word as the recognizer wrote it. */
  readonly key: string;
  readonly prev?: string;
  readonly next?: string;
  /** What the user wants instead. */
  readonly value: string;
  readonly updatedAt: number;
  readonly hits: number;
  /**
   * The learning step that stored this entry (AVA only, Negar ignores it): a step stores the word
   * for both neighbours and for each one alone, and forgetting removes the whole step.
   */
  readonly step?: string;
}

/** Negar's export format. */
export interface CorrectionsExport {
  readonly format: 'pinglish-corrections';
  readonly version: 1;
  readonly exportedAt: string;
  readonly entries: readonly CorrectionEntry[];
}

export const STORAGE_KEY = 'ava.corrections.v1';

/** Storage id of an entry with its context, as in Negar. */
export const entryId = learnedId;

export interface Context {
  readonly prev?: string;
  readonly next?: string;
}

/**
 * Corrections the user made, remembered on this device only. A correction applies to the same word
 * with the same neighbours: both, then the previous one, then the next one; a correction learned
 * without neighbours applies everywhere. Nothing is sent anywhere.
 */
@Injectable({ providedIn: 'root' })
export class LearnedCorrections {
  private readonly prefs = inject(LEARNED_PREFS);
  private readonly entries = signal<ReadonlyMap<string, CorrectionEntry>>(new Map());
  private readonly now = () => Date.now();
  private steps = 0;
  /** Unique enough for one device (randomUUID needs a secure context). */
  private readonly newStep = () =>
    `${this.now().toString(36)}-${(++this.steps).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  private loaded = false;
  /** Changed before the stored entries were read: write all of them once they are merged. */
  private dirty = false;
  /** A change could not be stored: it applies until the app closes. */
  readonly saveFailed = signal(false);

  /** Newest first. */
  readonly list = computed(() =>
    [...this.entries().values()].sort((a, b) => b.updatedAt - a.updatedAt),
  );
  /** Entries stored (one learning step stores up to three). */
  readonly size = computed(() => this.entries().size);
  /** The corrections as the user sees them: one per learning step. */
  readonly items = computed(() => groupEntries(this.entries().values()));

  readonly ready: Promise<void> = this.load();

  /** What each word should read, for the word suggester (it may run in a web worker). */
  readonly table = computed<LearnedTable>(
    () => new Map([...this.entries()].map(([id, e]) => [id, e.value])),
    // The same corrections again (a word learned once more): no new table, nothing to recheck.
    { equal: sameTable },
  );

  /** Synchronous; reads the signal, so callers re-run on changes. */
  readonly lookup = (key: string, prev?: string, next?: string): string | undefined =>
    this.match(key, { prev, next })?.value;

  /** The entry that wins for this word and context. */
  private match(key: string, { prev, next }: Context): CorrectionEntry | undefined {
    return learnedValue(this.entries(), key, prev, next);
  }

  /**
   * Remembers that `key` should read `value` with these neighbours (stored for both, the previous
   * and the next word, as in Negar). Learning the word itself back forgets it.
   */
  learn(key: string, value: string, context: Context = {}): void {
    const v = value.trim();
    if (!key || !v) return;
    if (v === key) return this.forget(key, context);
    const next = new Map(this.entries());
    const updatedAt = this.now();
    const step = this.newStep();
    for (const ctx of contexts(context)) {
      const id = entryId(key, ctx.prev, ctx.next);
      const old = next.get(id);
      next.set(id, {
        key,
        ...ctx,
        value: v,
        updatedAt,
        hits: (old?.hits ?? 0) + (old?.value === v ? 0 : 1),
        step,
      });
    }
    this.commit(next);
  }

  /**
   * Forgets the correction that applies to `key` in this context, with the other entries of the
   * same learning step. Other rules for the word stay.
   */
  forget(key: string, context: Context = {}): void {
    const winner = this.match(key, context);
    if (!winner) return;
    const next = new Map(this.entries());
    for (const [id, e] of next) {
      if (e.key === key && sameStep(e, winner)) next.delete(id);
    }
    this.commit(next);
  }

  remove(entry: CorrectionEntry): void {
    const next = new Map(this.entries());
    if (next.delete(entryId(entry.key, entry.prev, entry.next))) this.commit(next);
  }

  clear(): void {
    if (this.entries().size) this.commit(new Map());
  }

  /** Forgets these entries (a learned item, or several). */
  removeEntries(entries: Iterable<CorrectionEntry>): void {
    const next = new Map(this.entries());
    let changed = false;
    for (const e of entries) changed = next.delete(entryId(e.key, e.prev, e.next)) || changed;
    if (changed) this.commit(next);
  }

  /**
   * Replaces the entries of one learned item by a corrected one: the word, what it should read and
   * its neighbours, stored as one learning step (as `learn` does), with its use counts kept.
   * Fallback rules another learning step stored for the word stay as they are. Returns `taken`, and
   * changes nothing, when another correction already holds exactly this word and these neighbours.
   */
  edit(
    entries: readonly CorrectionEntry[],
    change: { key: string; value: string } & Context,
  ): 'ok' | 'taken' {
    const key = change.key.trim();
    const value = change.value.trim();
    if (!key || !value) return 'ok';
    const own = new Map(entries.map((e) => [entryId(e.key, e.prev, e.next), e]));
    const prev = change.prev?.trim() || undefined;
    const after = change.next?.trim() || undefined;
    const others = this.entries();
    const isOthers = (id: string) => others.has(id) && !own.has(id);
    if (key !== value && isOthers(entryId(key, prev, after))) return 'taken';
    const next = new Map(others);
    for (const id of own.keys()) next.delete(id);
    if (key !== value) {
      const hits = Math.max(1, ...entries.map((e) => e.hits));
      const updatedAt = this.now();
      const step = this.newStep();
      for (const ctx of contexts({ prev, next: after })) {
        const id = entryId(key, ctx.prev, ctx.next);
        if (isOthers(id)) continue;
        next.set(id, { key, ...ctx, value, updatedAt, hits: own.get(id)?.hits ?? hits, step });
      }
    }
    this.commit(next);
    return 'ok';
  }

  /** All entries as they are now, and a way to put them back (undo in the list). */
  snapshot(): ReadonlyMap<string, CorrectionEntry> {
    return this.entries();
  }

  restore(snapshot: ReadonlyMap<string, CorrectionEntry>): void {
    this.commit(new Map(snapshot));
  }

  exportJSON(): string {
    const data: CorrectionsExport = {
      format: 'pinglish-corrections',
      version: 1,
      exportedAt: new Date(this.now()).toISOString(),
      entries: this.list(),
    };
    return JSON.stringify(data, null, 2);
  }

  /**
   * Adds corrections from a Negar or AVA export, or a plain object { "word": "correction" }; the
   * newer entry wins. Returns how many were taken. Throws on anything else.
   */
  importJSON(json: string): number {
    const data: unknown = JSON.parse(json);
    const t = this.now();
    const incoming: CorrectionEntry[] = [];
    if (data && typeof data === 'object' && ('entries' in data || 'format' in data)) {
      // An export: only Negar's format, version 1.
      if (!isExport(data)) throw new Error('Unsupported format');
      for (const e of data.entries) {
        if (typeof e?.key !== 'string' || typeof e?.value !== 'string') continue;
        if (!e.key || !e.value.trim()) continue;
        incoming.push({
          key: e.key,
          ...(typeof e.prev === 'string' && e.prev ? { prev: e.prev } : {}),
          ...(typeof e.next === 'string' && e.next ? { next: e.next } : {}),
          value: e.value.trim(),
          updatedAt: Number.isFinite(e.updatedAt) ? e.updatedAt : t,
          hits: Number.isFinite(e.hits) ? e.hits : 1,
          ...(typeof e.step === 'string' && e.step ? { step: e.step } : {}),
        });
      }
    } else if (data && typeof data === 'object' && !Array.isArray(data)) {
      for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
        if (typeof value === 'string' && key && value.trim()) {
          incoming.push({ key, value: value.trim(), updatedAt: t, hits: 1 });
        }
      }
    } else {
      throw new Error('Unknown format');
    }
    const next = new Map(this.entries());
    let count = 0;
    for (const e of incoming) {
      const id = entryId(e.key, e.prev, e.next);
      const old = next.get(id);
      if (!old || old.updatedAt <= e.updatedAt) {
        next.set(id, e);
        count++;
      }
    }
    if (count) this.commit(next);
    return count;
  }

  private commit(next: Map<string, CorrectionEntry>): void {
    this.entries.set(next);
    if (!this.loaded) {
      this.dirty = true;
      return;
    }
    this.persist();
  }

  private persist(): void {
    const data = JSON.stringify({ version: 1, entries: [...this.entries().values()] });
    this.prefs.set(STORAGE_KEY, data).then(
      () => this.saveFailed.set(false),
      () => this.saveFailed.set(true),
    );
  }

  private async load(): Promise<void> {
    try {
      await this.read();
    } finally {
      this.loaded = true;
      if (this.dirty) this.persist();
    }
  }

  private async read(): Promise<void> {
    try {
      const raw = await this.prefs.get(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { entries?: CorrectionEntry[] };
      const loaded = new Map<string, CorrectionEntry>();
      for (const e of data.entries ?? []) {
        if (e && typeof e.key === 'string' && typeof e.value === 'string') {
          loaded.set(entryId(e.key, e.prev, e.next), e);
        }
      }
      // Corrections learned while loading stay; stored ones fill in around them.
      this.entries.update((now) => new Map([...loaded, ...now]));
    } catch {
      // Unreadable: start empty, keep the stored data untouched until the next change.
    }
  }
}

function isExport(data: object): data is CorrectionsExport {
  const e = data as Partial<CorrectionsExport>;
  return e.format === 'pinglish-corrections' && e.version === 1 && Array.isArray(e.entries);
}

/**
 * Whether an entry (of the same word) was stored by the winner's learning step. Entries without a
 * step id (older AVA versions, Negar) count by value and time, and also when they hold one of the
 * winner's neighbours: older versions could give the entries of one step different times.
 */
function sameStep(e: CorrectionEntry, winner: CorrectionEntry): boolean {
  if (winner.step) return e.step === winner.step;
  if (e.step || e.value !== winner.value) return false;
  if (e.updatedAt === winner.updatedAt) return true;
  const both = !!winner.prev && !!winner.next;
  return both && ((e.prev === winner.prev && !e.next) || (e.next === winner.next && !e.prev));
}

/** The contexts a correction is stored for: both neighbours, each one alone, or none. */
function contexts({ prev, next }: Context): Context[] {
  if (!prev && !next) return [{}];
  return [
    ...(prev && next ? [{ prev, next }] : []),
    ...(prev ? [{ prev }] : []),
    ...(next ? [{ next }] : []),
  ];
}

function sameTable(a: LearnedTable, b: LearnedTable): boolean {
  if (a.size !== b.size) return false;
  for (const [id, value] of a) if (b.get(id) !== value) return false;
  return true;
}
