import type { Context, CorrectionEntry } from './learned-corrections';

/**
 * One learned correction as the user sees it: the entries one learning step stored for a word
 * (with both neighbours, with each one alone) are one item.
 */
export interface LearnedItem {
  /** Stable while the item exists: its first entry's id. */
  readonly id: string;
  readonly key: string;
  readonly value: string;
  /** The neighbours it was learned with (none: everywhere). */
  readonly context: Context;
  readonly updatedAt: number;
  readonly hits: number;
  readonly entries: readonly CorrectionEntry[];
}

export type LearnedSort = 'newest' | 'used' | 'alpha';
export type LearnedFilter = 'all' | 'context' | 'everywhere';

export interface LearnedQuery {
  readonly search?: string;
  readonly sort?: LearnedSort;
  readonly filter?: LearnedFilter;
}

/** Groups entries by learning step. Entries without a step id (older versions, Negar) stand alone. */
export function groupEntries(entries: Iterable<CorrectionEntry>): LearnedItem[] {
  const groups = new Map<string, CorrectionEntry[]>();
  let alone = 0;
  for (const e of entries) {
    const id = e.step ? `${e.step}\u0000${e.key}\u0000${e.value}` : `\u0001${alone++}`;
    const group = groups.get(id);
    if (group) group.push(e);
    else groups.set(id, [e]);
  }
  return [...groups.values()].map((list) => {
    const widest = list.find((e) => e.prev && e.next);
    const prev = widest?.prev ?? list.find((e) => e.prev)?.prev;
    const next = widest?.next ?? list.find((e) => e.next)?.next;
    const first = list[0];
    return {
      id: `${first.step ?? ''}|${first.prev ?? ''}|${first.key}|${first.next ?? ''}`,
      key: first.key,
      value: first.value,
      context: { ...(prev ? { prev } : {}), ...(next ? { next } : {}) },
      updatedAt: Math.max(...list.map((e) => e.updatedAt)),
      hits: Math.max(...list.map((e) => e.hits)),
      entries: list,
    };
  });
}

/**
 * Persian text for matching: Arabic ي and ك as Persian, no half-spaces, tatweel or diacritics, so
 * «کتابها» finds «کتاب‌ها».
 */
export function searchForm(text: string): string {
  return text
    .toLowerCase()
    .replace(/ي|ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\p{Mn}|\u200c|\u0640/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The items that match the search and filter, sorted. */
export function queryItems(items: readonly LearnedItem[], query: LearnedQuery): LearnedItem[] {
  const terms = searchForm(query.search ?? '')
    .split(' ')
    .filter(Boolean);
  const filter = query.filter ?? 'all';
  const out = items.filter((item) => {
    const everywhere = !item.context.prev && !item.context.next;
    if (filter === 'context' && everywhere) return false;
    if (filter === 'everywhere' && !everywhere) return false;
    if (!terms.length) return true;
    const text = searchForm(
      [item.key, item.value, item.context.prev ?? '', item.context.next ?? ''].join(' '),
    );
    return terms.every((t) => text.includes(t));
  });
  const sort = query.sort ?? 'newest';
  const fa = new Intl.Collator('fa');
  return out.sort((a, b) =>
    sort === 'used'
      ? b.hits - a.hits || b.updatedAt - a.updatedAt
      : sort === 'alpha'
        ? fa.compare(a.key, b.key) || fa.compare(a.value, b.value)
        : b.updatedAt - a.updatedAt,
  );
}

/** One page of a list (1-based), with the page brought into range. */
export function pageOf<T>(list: readonly T[], page: number, size: number) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = Math.min(Math.max(1, page), pages);
  return { page: at, pages, items: list.slice((at - 1) * size, at * size) };
}
