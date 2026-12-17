import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTENT, LINKS, langPrefix, type Lang } from '../content';
import { homeData, PageMeta } from '../page-meta';

@Component({
  selector: 'site-home',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
})
export class HomePage {
  readonly lang = input.required<Lang>();
  protected readonly t = computed(() => CONTENT[this.lang()]);
  protected readonly prefix = computed(() => langPrefix(this.lang()));
  protected readonly links = LINKS;

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const t = this.t();
      meta.set({
        lang: t.lang,
        dir: t.dir,
        title: t.home.title,
        description: t.home.description,
        path: '',
        structuredData: homeData(t),
      });
    });
  }
}
