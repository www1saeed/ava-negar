import {
  type AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { type CorrectionEntry, LearnedCorrections } from './learned-corrections';
import {
  type LearnedFilter,
  type LearnedItem,
  type LearnedSort,
  pageOf,
  queryItems,
} from './learned-list';

/** Items per page: enough to scan, few enough to render at once on a phone. */
export const PAGE_SIZE = 50;

/**
 * All learned corrections in a dialog of their own: search, sort, filter, page through, edit and
 * delete, with an undo for the last change. Opened from the settings.
 */
@Component({
  selector: 'app-learned-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-slate-50 p-0 backdrop:bg-slate-900/40 sm:m-auto sm:h-[90dvh] sm:max-w-2xl sm:rounded-2xl sm:shadow-xl"
      aria-labelledby="learned-title"
      (close)="closed.emit()"
    >
      <div class="flex min-h-full flex-col gap-3 p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <header class="flex items-center justify-between gap-2">
          <h2 id="learned-title" class="text-xl font-bold text-brand-800">
            {{ t().learning.title }}
          </h2>
          <button type="button" class="btn-secondary" (click)="close()">
            {{ t().prefs.close }}
          </button>
        </header>

        <div class="flex flex-wrap items-end gap-2">
          <label class="flex min-w-48 flex-1 flex-col gap-1 text-sm text-slate-700">
            {{ t().learning.search }}
            <input
              type="search"
              class="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-base"
              dir="auto"
              autocomplete="off"
              spellcheck="false"
              autofocus
              [value]="search()"
              (input)="setSearch($any($event.target).value)"
            />
          </label>
          <label class="flex flex-col gap-1 text-sm text-slate-700">
            {{ t().learning.sort }}
            <select
              class="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              [value]="sort()"
              (change)="setSort($any($event.target).value)"
            >
              @for (s of sorts; track s.value) {
                <option [value]="s.value">{{ t().learning[s.label] }}</option>
              }
            </select>
          </label>
          <label class="flex flex-col gap-1 text-sm text-slate-700">
            {{ t().learning.filter }}
            <select
              class="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              [value]="filter()"
              (change)="setFilter($any($event.target).value)"
            >
              @for (f of filters; track f.value) {
                <option [value]="f.value">{{ t().learning[f.label] }}</option>
              }
            </select>
          </label>
        </div>

        <p class="flex flex-wrap items-center gap-2 text-sm text-slate-700" role="status">
          <span>{{
            t().learning.results(i18n.number(found().length), i18n.number(items().length))
          }}</span>
          @if (message(); as m) {
            <span class="font-medium">{{ m }}</span>
          }
          @if (undoTo()) {
            <button
              type="button"
              class="text-brand-700 underline underline-offset-4"
              (click)="undo()"
            >
              {{ t().learning.undo }}
            </button>
          }
        </p>

        @if (page().items.length) {
          <ul class="flex-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            @for (item of page().items; track item.id) {
              <li class="flex items-start gap-2 p-2">
                <input
                  type="checkbox"
                  class="settings-check mt-1"
                  [attr.aria-label]="t().learning.select(item.key, item.value)"
                  [checked]="selected().has(item.id)"
                  (change)="toggle(item, $any($event.target).checked)"
                />
                @if (editing() === item.id) {
                  <form
                    class="grid flex-1 grid-cols-2 gap-2 text-sm"
                    (submit)="$event.preventDefault(); save(item, form)"
                    #form
                  >
                    @for (field of fields; track field.name) {
                      <label class="flex flex-col gap-1 text-slate-700">
                        {{ t().learning[field.label] }}
                        <input
                          class="rounded-lg border border-slate-300 bg-white px-2 py-1 text-base"
                          dir="rtl"
                          lang="fa"
                          autocomplete="off"
                          spellcheck="false"
                          [name]="field.name"
                          [required]="field.required"
                          [value]="fieldValue(item, field.name)"
                          (keydown.escape)="cancelEdit($event)"
                        />
                      </label>
                    }
                    <div class="col-span-2 flex gap-2">
                      <button type="submit" class="btn-primary">{{ t().learning.save }}</button>
                      <button type="button" class="btn-secondary" (click)="editing.set(null)">
                        {{ t().learning.cancel }}
                      </button>
                    </div>
                  </form>
                } @else {
                  <span class="min-w-0 flex-1">
                    <span class="block" dir="rtl" lang="fa"
                      >{{ item.key }} ← <strong>{{ item.value }}</strong></span
                    >
                    <span class="block text-xs text-slate-500">{{ where(item) }}</span>
                  </span>
                  <button
                    type="button"
                    class="btn-secondary shrink-0 px-2 py-1 text-sm"
                    [attr.aria-label]="t().learning.editLabel(item.key, item.value)"
                    (click)="editing.set(item.id)"
                  >
                    {{ t().learning.edit }}
                  </button>
                  <button
                    type="button"
                    class="btn-secondary shrink-0 px-2 py-1 text-sm text-red-700"
                    [attr.aria-label]="t().learning.remove(item.key, item.value)"
                    (click)="remove([item])"
                  >
                    {{ t().learning.delete }}
                  </button>
                }
              </li>
            }
          </ul>
        } @else {
          <p
            class="flex-1 rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500"
          >
            {{ items().length ? t().learning.noResults : t().learning.count(0, '0') }}
          </p>
        }

        <footer class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-2">
            @if (page().items.length) {
              <button type="button" class="btn-secondary" (click)="selectPage()">
                {{ t().learning.selectPage }}
              </button>
            }
            @if (selected().size) {
              <button type="button" class="btn-secondary text-red-700" (click)="removeSelected()">
                {{ t().learning.deleteSelected(selected().size, i18n.number(selected().size)) }}
              </button>
            }
          </div>
          @if (page().pages > 1) {
            <nav class="flex items-center gap-2" [attr.aria-label]="t().learning.pages">
              <button
                type="button"
                class="btn-secondary px-3"
                [disabled]="page().page === 1"
                (click)="go(page().page - 1)"
              >
                {{ t().learning.prevPage }}
              </button>
              <span class="text-sm text-slate-700">{{
                t().learning.page(i18n.number(page().page), i18n.number(page().pages))
              }}</span>
              <button
                type="button"
                class="btn-secondary px-3"
                [disabled]="page().page === page().pages"
                (click)="go(page().page + 1)"
              >
                {{ t().learning.nextPage }}
              </button>
            </nav>
          }
        </footer>
      </div>
    </dialog>
  `,
})
export class LearnedDialog implements AfterViewInit {
  readonly closed = output<void>();
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  private readonly learned = inject(LearnedCorrections);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly sorts = [
    { value: 'newest', label: 'sortNewest' },
    { value: 'used', label: 'sortUsed' },
    { value: 'alpha', label: 'sortAlpha' },
  ] as const;
  protected readonly filters = [
    { value: 'all', label: 'filterAll' },
    { value: 'context', label: 'filterContext' },
    { value: 'everywhere', label: 'filterEverywhere' },
  ] as const;
  protected readonly fields = [
    { name: 'key', label: 'word', required: true },
    { name: 'value', label: 'correction', required: true },
    { name: 'prev', label: 'prevWord', required: false },
    { name: 'next', label: 'nextWord', required: false },
  ] as const;

  protected readonly search = signal('');
  protected readonly sort = signal<LearnedSort>('newest');
  protected readonly filter = signal<LearnedFilter>('all');
  private readonly pageNumber = signal(1);
  protected readonly editing = signal<string | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly message = signal<string | null>(null);
  /** The corrections before the last change, for its undo. */
  protected readonly undoTo = signal<ReadonlyMap<string, CorrectionEntry> | null>(null);

  protected readonly items = this.learned.items;
  protected readonly found = computed(() =>
    queryItems(this.items(), { search: this.search(), sort: this.sort(), filter: this.filter() }),
  );
  protected readonly page = computed(() => pageOf(this.found(), this.pageNumber(), PAGE_SIZE));

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal?.();
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    // Without <dialog> support (old WebViews, tests) the close event does not come.
    if (typeof dialog.close === 'function') dialog.close();
    else this.closed.emit();
  }

  protected setSearch(value: string): void {
    this.search.set(value);
    this.pageNumber.set(1);
  }

  protected setSort(value: LearnedSort): void {
    this.sort.set(value);
    this.pageNumber.set(1);
  }

  protected setFilter(value: LearnedFilter): void {
    this.filter.set(value);
    this.pageNumber.set(1);
  }

  protected go(page: number): void {
    this.pageNumber.set(page);
    this.editing.set(null);
  }

  protected where(item: LearnedItem): string {
    const t = this.t().learning;
    const { prev, next } = item.context;
    const parts = [...(prev ? [t.after(prev)] : []), ...(next ? [t.before(next)] : [])];
    return parts.length ? parts.join(', ') : t.everywhere;
  }

  protected fieldValue(item: LearnedItem, name: 'key' | 'value' | 'prev' | 'next'): string {
    return name === 'key' || name === 'value' ? item[name] : (item.context[name] ?? '');
  }

  protected toggle(item: LearnedItem, on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (on) next.add(item.id);
      else next.delete(item.id);
      return next;
    });
  }

  protected selectPage(): void {
    this.selected.update((s) => new Set([...s, ...this.page().items.map((i) => i.id)]));
  }

  protected save(item: LearnedItem, form: HTMLFormElement): void {
    const data = new FormData(form);
    const get = (name: string) => String(data.get(name) ?? '');
    if (!get('key').trim() || !get('value').trim()) return;
    this.change(() =>
      this.learned.edit(item.entries, {
        key: get('key'),
        value: get('value'),
        prev: get('prev'),
        next: get('next'),
      }),
    );
    this.editing.set(null);
    this.message.set(this.t().learning.changed);
  }

  protected cancelEdit(event: Event): void {
    // Esc for an input method's candidates is not ours; otherwise it closes the form, not the dialog.
    if ((event as KeyboardEvent).isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    this.editing.set(null);
  }

  protected remove(items: readonly LearnedItem[]): void {
    this.change(() => this.learned.removeEntries(items.flatMap((i) => i.entries)));
    const ids = new Set(items.map((i) => i.id));
    this.selected.update((s) => new Set([...s].filter((id) => !ids.has(id))));
    this.message.set(this.t().learning.deleted(items.length, this.i18n.number(items.length)));
  }

  protected removeSelected(): void {
    const ids = this.selected();
    this.remove(this.items().filter((i) => ids.has(i.id)));
  }

  protected undo(): void {
    const snapshot = this.undoTo();
    if (!snapshot) return;
    this.learned.restore(snapshot);
    this.undoTo.set(null);
    this.message.set(this.t().learning.undone);
  }

  /** Runs a change with the corrections before it kept for an undo. */
  private change(run: () => void): void {
    const before = this.learned.snapshot();
    run();
    this.undoTo.set(before);
  }
}
