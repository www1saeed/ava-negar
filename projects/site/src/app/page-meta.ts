import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LANGS, langPrefix, type Lang } from './content';

export const SITE_ORIGIN = 'https://ava.1irani.com';

/** Title, description, language, direction and hreflang links of the current page. */
@Injectable({ providedIn: 'root' })
export class PageMeta {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);

  set(options: {
    lang: Lang;
    dir: 'rtl' | 'ltr';
    title: string;
    description: string;
    path: string;
  }) {
    const html = this.document.documentElement;
    html.lang = options.lang;
    html.dir = options.dir;
    this.title.setTitle(options.title);
    this.meta.updateTag({ name: 'description', content: options.description });

    const head = this.document.head;
    for (const old of Array.from(head.querySelectorAll('link[data-page-link]'))) old.remove();
    const add = (rel: string, href: string, hreflang?: string) => {
      const link = this.document.createElement('link');
      link.rel = rel;
      link.href = SITE_ORIGIN + href;
      if (hreflang) link.hreflang = hreflang;
      link.setAttribute('data-page-link', '');
      head.appendChild(link);
    };
    add('canonical', langPrefix(options.lang) + options.path);
    for (const lang of LANGS) add('alternate', langPrefix(lang) + options.path, lang);
    add('alternate', langPrefix('fa') + options.path, 'x-default');
  }
}
