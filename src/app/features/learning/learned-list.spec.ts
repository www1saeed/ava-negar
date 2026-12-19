import type { CorrectionEntry } from './learned-corrections';
import { groupEntries, pageOf, queryItems, searchForm } from './learned-list';

const entry = (e: Partial<CorrectionEntry> & Pick<CorrectionEntry, 'key' | 'value'>) =>
  ({ updatedAt: 1, hits: 1, ...e }) as CorrectionEntry;

describe('learned list', () => {
  it('shows the entries of one learning step as one item with its neighbours', () => {
    const items = groupEntries([
      entry({ key: 'سد', value: 'صد', prev: 'و', next: 'تومان', step: 'a' }),
      entry({ key: 'سد', value: 'صد', prev: 'و', step: 'a' }),
      entry({ key: 'سد', value: 'صد', next: 'تومان', step: 'a' }),
      entry({ key: 'موزوع', value: 'موضوع' }),
      entry({ key: 'موزوع', value: 'موضوع', prev: 'این' }),
    ]);
    expect(items.map((i) => [i.key, i.context, i.entries.length])).toEqual([
      ['سد', { prev: 'و', next: 'تومان' }, 3],
      ['موزوع', {}, 1],
      ['موزوع', { prev: 'این' }, 1],
    ]);
  });

  it('finds words whatever the spelling of ی, ک and the half-space', () => {
    expect(searchForm('كتاب‌ها ي')).toBe('کتابها ی');
    const items = groupEntries([
      entry({ key: 'کتابها', value: 'کتاب‌ها', next: 'را' }),
      entry({ key: 'سد', value: 'صد', prev: 'یک' }),
    ]);
    expect(queryItems(items, { search: 'كتاب' }).map((i) => i.key)).toEqual(['کتابها']);
    // Several words: all must match, in the word, the correction or the neighbours.
    expect(queryItems(items, { search: 'صد یک' }).map((i) => i.key)).toEqual(['سد']);
    expect(queryItems(items, { search: 'صد را' })).toEqual([]);
  });

  it('filters by context and sorts', () => {
    const items = groupEntries([
      entry({ key: 'ب', value: 'ب۲', updatedAt: 3, hits: 1 }),
      entry({ key: 'آ', value: 'آ۲', prev: 'x', updatedAt: 1, hits: 5 }),
      entry({ key: 'پ', value: 'پ۲', next: 'y', updatedAt: 2, hits: 2 }),
    ]);
    const keys = (q: Parameters<typeof queryItems>[1]) => queryItems(items, q).map((i) => i.key);
    expect(keys({})).toEqual(['ب', 'پ', 'آ']);
    expect(keys({ sort: 'used' })).toEqual(['آ', 'پ', 'ب']);
    expect(keys({ sort: 'alpha' })).toEqual(['آ', 'ب', 'پ']);
    expect(keys({ filter: 'context' })).toEqual(['پ', 'آ']);
    expect(keys({ filter: 'everywhere' })).toEqual(['ب']);
  });

  it('pages through a list and keeps the page in range', () => {
    const list = Array.from({ length: 120 }, (_, i) => i);
    expect(pageOf(list, 3, 50)).toEqual({ page: 3, pages: 3, items: list.slice(100) });
    expect(pageOf(list, 9, 50).page).toBe(3);
    expect(pageOf([], 1, 50)).toEqual({ page: 1, pages: 1, items: [] });
  });

  it('groups and searches 2,000 corrections quickly', () => {
    const entries = Array.from({ length: 2000 }, (_, i) =>
      entry({ key: `واژه${i}`, value: `کلمه${i}`, prev: 'این', step: `s${i}`, updatedAt: i }),
    );
    const t0 = performance.now();
    const items = groupEntries(entries);
    queryItems(items, { search: 'کلمه۱' });
    queryItems(items, { search: '', sort: 'alpha' });
    expect(items).toHaveLength(2000);
    expect(performance.now() - t0).toBeLessThan(300);
  });
});
