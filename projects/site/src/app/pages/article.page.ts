import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { APK_RELEASED, CONTENT, LINKS, type Lang, type PageKey } from '../content';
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
  protected readonly t = computed(() => CONTENT[this.lang()]);
  protected readonly article = computed(() => this.t().pages[this.page()]);
  protected readonly links = LINKS;
  protected readonly apkReleased = APK_RELEASED;

  constructor() {
    const meta = inject(PageMeta);
    effect(() => {
      const t = this.t();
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
