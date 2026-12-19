import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LINKS, langPrefix, type Lang, type SiteContent } from '../content/types';
import { homeData, PageMeta } from '../page-meta';

@Component({
  selector: 'site-home',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.page.html',
})
export class HomePage {
  readonly lang = input.required<Lang>();
  readonly content = input.required<SiteContent>();
  protected readonly prefix = computed(() => langPrefix(this.lang()));
  protected readonly links = LINKS;

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const t = this.content();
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
