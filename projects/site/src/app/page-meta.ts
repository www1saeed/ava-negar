import { DOCUMENT, inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LANGS, LINKS, langPrefix, type Lang, type PageKey, type SiteContent } from './content';

export const SITE_ORIGIN = 'https://ava.1irani.com';
const IMAGE = `${SITE_ORIGIN}/icons/icon-512x512.png`;
const CONTENT_NAME = 'AVA Negar – آوا نگار';
const LOCALE: Readonly<Record<Lang, string>> = { fa: 'fa_IR', en: 'en_US', de: 'de_DE' };

type Json = Readonly<Record<string, unknown>>;

/**
 * Where a page lives: GitHub Pages serves each page as a folder and redirects the path without
 * the trailing slash, so links, canonical URLs and the sitemap all use it.
 */
export const pagePath = (lang: Lang, page = '') => langPrefix(lang) + (page ? `${page}/` : '');

/**
 * Title, description, language, direction, hreflang links, Open Graph tags and structured data
 * (JSON-LD) of the current page. Prerendering writes all of it into the static HTML.
 */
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
    structuredData?: readonly Json[];
  }) {
    const html = this.document.documentElement;
    html.lang = options.lang;
    html.dir = options.dir;
    this.title.setTitle(options.title);
    const url = SITE_ORIGIN + pagePath(options.lang, options.path);

    const named: Record<string, string> = {
      description: options.description,
      robots: 'index, follow',
      'twitter:card': 'summary',
      'twitter:title': options.title,
      'twitter:description': options.description,
      'twitter:image': IMAGE,
    };
    for (const [name, content] of Object.entries(named)) this.meta.updateTag({ name, content });
    const properties: Record<string, string> = {
      'og:type': 'website',
      'og:site_name': CONTENT_NAME,
      'og:title': options.title,
      'og:description': options.description,
      'og:url': url,
      'og:image': IMAGE,
      'og:image:width': '512',
      'og:image:height': '512',
      'og:locale': LOCALE[options.lang],
    };
    for (const [property, content] of Object.entries(properties)) {
      this.meta.updateTag({ property, content });
    }
    for (const old of this.meta.getTags('property="og:locale:alternate"')) {
      this.meta.removeTagElement(old);
    }
    for (const lang of LANGS) {
      if (lang !== options.lang) {
        this.meta.addTag({ property: 'og:locale:alternate', content: LOCALE[lang] });
      }
    }

    const head = this.document.head;
    for (const old of Array.from(head.querySelectorAll('[data-page-link]'))) old.remove();
    const add = (rel: string, href: string, hreflang?: string) => {
      const link = this.document.createElement('link');
      link.rel = rel;
      link.href = SITE_ORIGIN + href;
      if (hreflang) link.hreflang = hreflang;
      link.setAttribute('data-page-link', '');
      head.appendChild(link);
    };
    add('canonical', pagePath(options.lang, options.path));
    for (const lang of LANGS) add('alternate', pagePath(lang, options.path), lang);
    add('alternate', pagePath('fa', options.path), 'x-default');

    if (options.structuredData?.length) {
      const script = this.document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-page-link', '');
      // "<" escaped so no text can close the script element.
      script.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@graph': options.structuredData,
      }).replace(/</g, '\\u003c');
      head.appendChild(script);
    }
  }
}

/** The app with what it can do and where it runs, the FAQ and the website itself. */
export function homeData(t: SiteContent): readonly Json[] {
  const url = SITE_ORIGIN + langPrefix(t.lang);
  return [
    {
      '@type': 'WebSite',
      '@id': `${SITE_ORIGIN}/#website`,
      name: CONTENT_NAME,
      alternateName: ['AVA Negar', 'آوا نگار'],
      url: `${SITE_ORIGIN}/`,
      inLanguage: LANGS,
    },
    {
      '@type': ['SoftwareApplication', 'WebApplication'],
      '@id': `${SITE_ORIGIN}/#app`,
      name: t.siteName,
      alternateName: CONTENT_NAME,
      description: t.home.description,
      url,
      image: IMAGE,
      applicationCategory: 'UtilitiesApplication',
      applicationSubCategory: 'Speech recognition',
      operatingSystem: 'Android, iOS, iPadOS, Windows, macOS, Linux, ChromeOS',
      browserRequirements: 'Chrome, Edge, Firefox or Safari with WebAssembly',
      installUrl: SITE_ORIGIN + LINKS.app,
      downloadUrl: SITE_ORIGIN + pagePath(t.lang, 'download'),
      softwareHelp: SITE_ORIGIN + pagePath(t.lang, 'guide'),
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
      inLanguage: t.lang,
      availableLanguage: LANGS,
      featureList: [...t.home.features, ...t.home.platforms].map((f) => `${f.title}: ${f.text}`),
      codeRepository: LINKS.repo,
      author: { '@type': 'Person', name: t.footer.author, url: LINKS.author },
    },
    {
      '@type': 'FAQPage',
      inLanguage: t.lang,
      mainEntity: t.home.faq.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ];
}

/** Breadcrumbs for every article; the download page adds the iPhone install steps. */
export function articleData(t: SiteContent, page: PageKey): readonly Json[] {
  const home = SITE_ORIGIN + langPrefix(t.lang);
  const data: Json[] = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: t.siteName, item: home },
        {
          '@type': 'ListItem',
          position: 2,
          name: t.pages[page].title,
          item: SITE_ORIGIN + pagePath(t.lang, page),
        },
      ],
    },
  ];
  if (page === 'download') {
    data.push({
      '@type': 'HowTo',
      name: t.download.iosTitle,
      description: t.download.iosLead,
      inLanguage: t.lang,
      step: t.download.iosSteps.map((text, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        text,
      })),
    });
  }
  return data;
}
