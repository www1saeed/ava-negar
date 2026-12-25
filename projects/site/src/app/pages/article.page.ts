import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import {
  APK_RELEASED,
  addonLinks,
  LINKS,
  type Lang,
  type PageKey,
  type SiteContent,
} from '../content/types';
import { articleData, PageMeta } from '../page-meta';

/** Guide, how it works, download and about: a lead and a list of sections. */
@Component({
  selector: 'site-article',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './article.page.html',
})
export class ArticlePage {
  readonly lang = input.required<Lang>();
  readonly page = input.required<PageKey>();
  readonly content = input.required<SiteContent>();
  protected readonly article = computed(() => this.content().pages[this.page()]);
  protected readonly links = LINKS;
  protected readonly addons = computed(() => addonLinks(this.lang()));
  protected readonly apkReleased = APK_RELEASED;

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const t = this.content();
      const article = this.article();
      meta.set({
        lang: t.lang,
        dir: t.dir,
        title: `${article.title} – ${t.siteName}`,
        description: article.lead,
        path: this.page(),
        structuredData: articleData(t, this.page()),
      });
    });
  }
}
