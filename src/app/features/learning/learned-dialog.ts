import {
  type AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  afterNextRender,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { Icon } from '../../shared/icon';
import { Tooltip } from '../../shared/tooltip.directive';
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
  imports: [Icon, Tooltip],
  template: `
    <dialog
      #dialog
      class="m-0 h-dvh max-h-none w-full max-w-none bg-slate-50 p-0 backdrop:bg-black/50 sm:m-auto sm:h-[90dvh] sm:max-w-2xl sm:rounded-2xl sm:shadow-xl"
      aria-labelledby="learned-title"
      (close)="closed.emit()"
    >
      <div class="flex h-full flex-col">
        <!-- Title, search and the controls stay in view while the list scrolls. -->
        <div class="flex flex-col gap-3 border-b border-slate-200 bg-surface p-4 pb-3">
          <header class="flex items-center justify-between gap-2">
            <h2 id="learned-title" class="text-xl font-bold text-brand-800">
              {{ t().learning.title }}
            </h2>
            <button
              type="button"
              class="btn-icon size-10"
              [appTooltip]="t().prefs.close"
              (click)="close()"
            >
              <app-icon name="close" [size]="20" />
            </button>
          </header>

          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 start-3 flex items-center text-slate-400"
            >
              <app-icon name="search" [size]="18" />
            </span>
            <input
              #searchBox
              type="search"
              class="w-full rounded-xl border border-slate-300 bg-surface py-2 ps-10 pe-3 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
              dir="auto"
              autocomplete="off"
              spellcheck="false"
              autofocus
              [attr.aria-label]="t().learning.search"
              [placeholder]="t().learning.searchHint"
              [value]="search()"
              (input)="setSearch($any($event.target).value)"
            />
          </div>

          <div class="flex flex-wrap items-center gap-2 text-sm">
            <select
              class="rounded-lg border border-slate-300 bg-surface px-2 py-1.5"
              [attr.aria-label]="t().learning.sort"
              [value]="sort()"
              (change)="setSort($any($event.target).value)"
            >
              @for (s of sorts; track s.value) {
                <option [value]="s.value">{{ t().learning[s.label] }}</option>
              }
            </select>
            <select
              class="rounded-lg border border-slate-300 bg-surface px-2 py-1.5"
              [attr.aria-label]="t().learning.filter"
              [value]="filter()"
              (change)="setFilter($any($event.target).value)"
            >
              @for (f of filters; track f.value) {
                <option [value]="f.value">{{ t().learning[f.label] }}</option>
              }
            </select>
            <span class="ms-auto text-slate-500" role="status">{{
              t().learning.results(i18n.number(found().length), i18n.number(items().length))
            }}</span>
          </div>
        </div>

        <!-- Selection bar: select the page, delete the selected, undo the last change. -->
        @if (page().items.length || message()) {
          <div
            class="flex min-h-12 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-1.5 text-sm"
          >
            @if (page().items.length) {
              <label class="flex cursor-pointer items-center gap-2 text-slate-700">
                <input
                  type="checkbox"
                  class="settings-check"
                  [checked]="pageSelected() === 'all'"
                  [indeterminate]="pageSelected() === 'some'"
                  (change)="selectPage($any($event.target).checked)"
                />
                {{ t().learning.selectPage }}
              </label>
            }
            @if (selected().size) {
              <button
                type="button"
                class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-red-700 hover:bg-red-50"
                (click)="removeSelected()"
              >
                <app-icon name="clear" [size]="16" />
                {{ t().learning.deleteSelected(selected().size, i18n.number(selected().size)) }}
              </button>
            }
            <span class="ms-auto flex items-center gap-2" aria-live="polite">
              @if (message(); as m) {
                <span class="text-slate-700">{{ m }}</span>
              }
              @if (undoTo()) {
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-brand-700 hover:bg-brand-50"
                  (click)="undo()"
                >
                  <app-icon name="undo" [size]="16" />
                  {{ t().learning.undo }}
                </button>
              }
            </span>
          </div>
        }

        <div class="min-h-0 flex-1 overflow-y-auto">
          @if (page().items.length) {
            <ul class="divide-y divide-slate-100">
              @for (item of page().items; track item.id; let row = $index) {
                <li
                  class="flex items-center gap-3 px-4 py-2 hover:bg-slate-50"
                  [class.bg-brand-50]="selected().has(item.id) || editing() === item.id"
                >
                  <input
                    type="checkbox"
                    class="settings-check shrink-0"
                    [attr.aria-label]="t().learning.select(item.key, item.value)"
                    [checked]="selected().has(item.id)"
                    (change)="toggle(item, $any($event.target).checked)"
                  />
                  @if (editing() === item.id) {
                    <form
                      #form
                      class="grid flex-1 grid-cols-1 gap-2 py-1 text-sm sm:grid-cols-2"
                      (submit)="$event.preventDefault(); save(item, form)"
                    >
                      @for (field of fields; track field.name; let first = $first) {
                        <label class="flex flex-col gap-1 text-slate-600">
                          {{ t().learning[field.label] }}
                          <input
                            class="rounded-lg border border-slate-300 bg-surface px-2 py-1.5 text-base focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200"
                            dir="rtl"
                            lang="fa"
                            autocomplete="off"
                            spellcheck="false"
                            [name]="field.name"
                            [required]="field.required"
                            [value]="fieldValue(item, field.name)"
                            [attr.autofocus]="first || null"
                            (keydown.escape)="cancelEdit($event)"
                          />
                        </label>
                      }
                      <div class="flex gap-2 sm:col-span-2">
                        <button type="submit" class="btn-primary py-1.5">
                          {{ t().learning.save }}
                        </button>
                        <button
                          type="button"
                          class="rounded-xl px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                          (click)="editing.set(null)"
                        >
                          {{ t().learning.cancel }}
                        </button>
                      </div>
                    </form>
                  } @else {
                    <div class="min-w-0 flex-1">
                      <div class="inline-flex flex-wrap items-baseline gap-x-2" dir="rtl" lang="fa">
                        <span class="text-slate-500">{{ item.key }}</span>
                        <span class="text-slate-400" aria-hidden="true">←</span>
                        <span class="font-semibold text-slate-900">{{ item.value }}</span>
                      </div>
                      <div class="mt-0.5 flex flex-wrap gap-1 text-xs">
                        @if (item.context.prev || item.context.next) {
                          @if (item.context.prev) {
                            <span class="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{{
                              t().learning.after(item.context.prev)
                            }}</span>
                          }
                          @if (item.context.next) {
                            <span class="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{{
                              t().learning.before(item.context.next)
                            }}</span>
                          }
                        } @else {
                          <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">{{
                            t().learning.everywhere
                          }}</span>
                        }
                      </div>
                    </div>
                    <div class="flex shrink-0 gap-1">
                      <button
                        type="button"
                        class="btn-icon size-10 border-transparent bg-transparent shadow-none"
                        [appTooltip]="t().learning.edit"
                        [tooltipLabel]="t().learning.editLabel(item.key, item.value)"
                        (click)="editing.set(item.id)"
                      >
                        <app-icon name="edit" [size]="18" />
                      </button>
                      <button
                        type="button"
                        class="btn-icon size-10 border-transparent bg-transparent text-red-700 shadow-none hover:bg-red-50"
                        [appTooltip]="t().learning.delete"
                        [tooltipLabel]="t().learning.remove(item.key, item.value)"
                        data-delete
                        (click)="remove([item], row)"
                      >
                        <app-icon name="clear" [size]="18" />
                      </button>
                    </div>
                  }
                </li>
              }
            </ul>
          } @else {
            <p class="p-10 text-center text-slate-500">
              {{ items().length ? t().learning.noResults : t().learning.count(0, '0') }}
            </p>
          }
        </div>

        @if (page().pages > 1) {
          <nav
            class="flex items-center justify-center gap-2 border-t border-slate-200 bg-surface p-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]"
            [attr.aria-label]="t().learning.pages"
          >
            <button
              type="button"
              class="btn-icon size-10"
              [appTooltip]="t().learning.prevPage"
              [disabled]="page().page === 1"
              (click)="go(page().page - 1)"
            >
              <app-icon name="back" [size]="20" />
            </button>
            <span class="min-w-28 text-center text-sm text-slate-700">{{
              t().learning.page(i18n.number(page().page), i18n.number(page().pages))
            }}</span>
            <button
              type="button"
              class="btn-icon size-10"
              [appTooltip]="t().learning.nextPage"
              [disabled]="page().page === page().pages"
              (click)="go(page().page + 1)"
            >
              <app-icon name="forward" [size]="20" />
            </button>
          </nav>
        }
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
  private readonly searchBox = viewChild.required<ElementRef<HTMLInputElement>>('searchBox');
  private readonly injector = inject(Injector);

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
    this.keepFoundSelected();
  }

  protected setSort(value: LearnedSort): void {
    this.sort.set(value);
    this.pageNumber.set(1);
  }

  protected setFilter(value: LearnedFilter): void {
    this.filter.set(value);
    this.pageNumber.set(1);
    this.keepFoundSelected();
  }

  /** A new search or filter drops the selected items it hides: deleting never takes unseen ones. */
  private keepFoundSelected(): void {
    if (!this.selected().size) return;
    const found = new Set(this.found().map((i) => i.id));
    this.selected.update((s) => new Set([...s].filter((id) => found.has(id))));
  }

  protected go(page: number): void {
    this.pageNumber.set(page);
    this.editing.set(null);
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

  /** Whether the items on this page are selected: all, some or none. */
  protected readonly pageSelected = computed(() => {
    const ids = this.page().items.map((i) => i.id);
    const n = ids.filter((id) => this.selected().has(id)).length;
    return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
  });

  protected selectPage(on: boolean): void {
    const ids = this.page().items.map((i) => i.id);
    this.selected.update((s) => {
      const next = new Set(s);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  protected save(item: LearnedItem, form: HTMLFormElement): void {
    const data = new FormData(form);
    const get = (name: string) => String(data.get(name) ?? '');
    if (!get('key').trim() || !get('value').trim()) return;
    const before = this.learned.snapshot();
    const result = this.learned.edit(item.entries, {
      key: get('key'),
      value: get('value'),
      prev: get('prev'),
      next: get('next'),
    });
    if (result === 'taken') {
      this.message.set(this.t().learning.taken);
      return;
    }
    this.undoTo.set(before);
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

  /** Deletes items; `row` is the row of a single delete, whose focus moves to the row after it. */
  protected remove(items: readonly LearnedItem[], row?: number): void {
    this.change(() => this.learned.removeEntries(items.flatMap((i) => i.entries)));
    const ids = new Set(items.map((i) => i.id));
    this.selected.update((s) => new Set([...s].filter((id) => !ids.has(id))));
    this.message.set(this.t().learning.deleted(items.length, this.i18n.number(items.length)));
    if (row !== undefined) this.focusRow(row);
  }

  protected removeSelected(): void {
    const ids = this.selected();
    this.remove(this.found().filter((i) => ids.has(i.id)));
    this.searchBox().nativeElement.focus();
  }

  /** Keeps the keyboard in the list: the delete button now in this row, else the last, else search. */
  private focusRow(row: number): void {
    afterNextRender(
      () => {
        const buttons = this.dialog().nativeElement.querySelectorAll<HTMLElement>('[data-delete]');
        (buttons[Math.min(row, buttons.length - 1)] ?? this.searchBox().nativeElement).focus();
      },
      { injector: this.injector },
    );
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
