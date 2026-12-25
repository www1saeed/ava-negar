import { readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { addonLinks, CONTENT, LANGS, PAGES, langPrefix, type SiteContent } from './content';

it('lists only published site and app routes in llms.txt', () => {
  const content = readFileSync('projects/site/public/llms.txt', 'utf8');
  const links = Array.from(
    content.matchAll(/\]\((https:\/\/ava\.1irani\.com\/[^)\s]*)\)/g),
    ([, url]) => new URL(url).pathname,
  );
  const publishedPaths = new Set([
    '/app/',
    ...LANGS.flatMap((lang) => [
      langPrefix(lang),
      ...PAGES.map((page) => `${langPrefix(lang)}${page}/`),
    ]),
  ]);
  expect(links).not.toHaveLength(0);
  expect(links.filter((path) => !publishedPaths.has(path))).toEqual([]);
});

describe('site', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          routes,
          withComponentInputBinding(),
          withRouterConfig({ paramsInheritanceStrategy: 'always' }),
        ),
      ],
    });
  });

  it('renders the Persian home page at the root, right to left', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(harness.routeNativeElement?.textContent).toContain(CONTENT.fa.home.tagline);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
  });

  it('associates the dictation link with the setup instructions in every language', async () => {
    const harness = await RouterTestingHarness.create();
    for (const lang of LANGS) {
      await harness.navigateByUrl(lang === 'fa' ? '/' : `/${lang}`);
      const page = harness.routeNativeElement;
      const link = page?.querySelector('a[href="/app/"][aria-describedby="first-run"]');
      expect(link?.textContent?.trim()).toBe(CONTENT[lang].home.primary);
      expect(page?.querySelector('#first-run')?.textContent?.trim()).toBe(
        CONTENT[lang].home.firstRun,
      );
    }
  });

  it('serves every page in every language', async () => {
    const harness = await RouterTestingHarness.create();
    for (const lang of LANGS) {
      for (const page of PAGES) {
        const prefix = lang === 'fa' ? '/' : `/${lang}/`;
        await harness.navigateByUrl(prefix + page);
        expect(harness.routeNativeElement?.textContent).toContain(CONTENT[lang].pages[page].title);
        expect(document.documentElement.lang).toBe(lang);
      }
    }
  });

  it('links to the sister project Negar on every page', async () => {
    const harness = await RouterTestingHarness.create('/en/how');
    const links = Array.from(
      harness.fixture.nativeElement.querySelectorAll('a'),
    ) as HTMLAnchorElement[];
    expect(links.some((a) => a.href === 'https://negar.1irani.com/')).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/en/how');
  });

  it('keeps the current page when switching languages', async () => {
    const harness = await RouterTestingHarness.create('/en/how');
    const links = Array.from(
      harness.fixture.nativeElement.querySelectorAll('a[hreflang]'),
    ) as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/how', '/en/how', '/de/how']);
  });

  it('skips to the content of the current page, not the home page', async () => {
    const harness = await RouterTestingHarness.create('/de/guide');
    const skip = harness.fixture.nativeElement.querySelector(
      'a[href$="#main"]',
    ) as HTMLAnchorElement;
    expect(skip.getAttribute('href')).toBe('/de/guide#main');
    skip.click();
    expect(document.activeElement?.id).toBe('main');
    expect(TestBed.inject(Router).url).toBe('/de/guide');
  });

  it('links to the add-on stores on the home and the download page, in the language', async () => {
    const harness = await RouterTestingHarness.create();
    for (const path of ['/de', '/de/download']) {
      await harness.navigateByUrl(path);
      const hrefs = Array.from(harness.routeNativeElement!.querySelectorAll('a'), (a) => a.href);
      for (const { url } of addonLinks('de')) expect(hrefs).toContain(url);
    }
    expect(harness.routeNativeElement!.querySelector('#addon ol')).not.toBeNull();
  });

  it('gives every language the same structure', () => {
    const shape = (c: SiteContent) =>
      PAGES.map((p) =>
        c.pages[p].sections.map((s) => [!!s.paragraphs, s.list?.length, s.steps?.length]),
      );
    for (const lang of LANGS) expect(shape(CONTENT[lang])).toEqual(shape(CONTENT.en));
  });
});

describe('pageOf', () => {
  it('finds the page key in a path', async () => {
    const { pageOf } = await import('./content');
    expect(pageOf('/')).toBe('');
    expect(pageOf('/en')).toBe('');
    expect(pageOf('/how')).toBe('how');
    expect(pageOf('/de/guide/')).toBe('guide');
    expect(pageOf('/en/about#main')).toBe('about');
  });
});

describe('search engines', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          routes,
          withComponentInputBinding(),
          withRouterConfig({ paramsInheritanceStrategy: 'always' }),
        ),
      ],
    });
  });

  it('keeps canonical and alternate links consistent when changing language', async () => {
    const harness = await RouterTestingHarness.create('/guide');
    const origin = 'https://ava.1irani.com';
    for (const [lang, prefix] of [
      ['fa', ''],
      ['de', 'de/'],
      ['en', 'en/'],
    ]) {
      await harness.navigateByUrl('/' + prefix + 'guide');
      expect(document.documentElement.lang).toBe(lang);
      const canonicals = Array.from(
        document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]'),
      );
      expect(canonicals.map((link) => link.href)).toEqual([`${origin}/${prefix}guide/`]);
      const alternates = Array.from(
        document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]'),
      );
      expect(alternates).toHaveLength(4);
      expect(Object.fromEntries(alternates.map((link) => [link.hreflang, link.href]))).toEqual({
        fa: `${origin}/guide/`,
        de: `${origin}/de/guide/`,
        en: `${origin}/en/guide/`,
        'x-default': `${origin}/guide/`,
      });
    }
  });

  it('gives search engines a description, Open Graph tags and structured data', async () => {
    const harness = await RouterTestingHarness.create('/en');
    const head = document.head;
    const content = (selector: string) => head.querySelector(selector)?.getAttribute('content');
    expect(content('meta[name="description"]')).toBe(CONTENT.en.home.description);
    expect(content('meta[property="og:url"]')).toBe('https://ava.1irani.com/en/');
    expect(content('meta[property="og:locale"]')).toBe('en_US');
    const ld = () =>
      JSON.parse(head.querySelector('script[type="application/ld+json"]')!.textContent!)[
        '@graph'
      ] as { '@type': string | string[]; mainEntity?: unknown[]; step?: unknown[] }[];
    const faq = ld().find((n) => n['@type'] === 'FAQPage');
    expect(faq?.mainEntity).toHaveLength(CONTENT.en.home.faq.length);
    expect(ld().some((n) => [n['@type']].flat().includes('SoftwareApplication'))).toBe(true);

    await harness.navigateByUrl('/download');
    expect(head.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
    expect(ld().find((n) => n['@type'] === 'HowTo')?.step).toHaveLength(
      CONTENT.fa.download.iosSteps.length,
    );
    expect(harness.routeNativeElement?.textContent).toContain(CONTENT.fa.download.iosTitle);
    for (const lang of LANGS) {
      expect(CONTENT[lang].home.description.length).toBeLessThanOrEqual(170);
    }
  });
});
