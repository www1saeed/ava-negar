import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  withComponentInputBinding,
  withRouterConfig,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { CONTENT, LANGS, PAGES, type SiteContent } from './content';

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

  it('gives every language the same structure', () => {
    const shape = (c: SiteContent) =>
      PAGES.map((p) =>
        c.pages[p].sections.map((s) => [!!s.paragraphs, s.list?.length, s.steps?.length]),
      );
    for (const lang of LANGS) expect(shape(CONTENT[lang])).toEqual(shape(CONTENT.en));
  });
});
