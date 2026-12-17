export type Lang = 'fa' | 'en' | 'de';
export type PageKey = 'guide' | 'how' | 'download' | 'about';

export const LANGS: readonly Lang[] = ['fa', 'en', 'de'];
export const PAGES: readonly PageKey[] = ['guide', 'how', 'download', 'about'];

/** Path prefix of a language: Persian is the default at the root. */
export const langPrefix = (lang: Lang) => (lang === 'fa' ? '/' : `/${lang}/`);

export const LINKS = {
  app: '/app/',
  repo: 'https://github.com/www1saeed/ava-negar',
  releases: 'https://github.com/www1saeed/ava-negar/releases/latest',
  issues: 'https://github.com/www1saeed/ava-negar/issues',
  negar: 'https://negar.1irani.com/',
  negarRepo: 'https://github.com/www1saeed/negar',
  sherpa: 'https://github.com/k2-fsa/sherpa-onnx',
} as const;

/** One block of an article: a heading with paragraphs, a list and/or numbered steps. */
export interface Section {
  readonly title: string;
  readonly paragraphs?: readonly string[];
  readonly list?: readonly string[];
  readonly steps?: readonly string[];
}

export interface Feature {
  readonly title: string;
  readonly text: string;
}

/** Everything the website says, in one language. Each language must fill every field. */
export interface SiteContent {
  readonly lang: Lang;
  readonly dir: 'rtl' | 'ltr';
  readonly languageName: string;
  readonly siteName: string;
  readonly nav: Readonly<Record<'home' | PageKey, string>> & { readonly openApp: string };
  readonly home: {
    readonly title: string;
    readonly tagline: string;
    readonly intro: string;
    readonly primary: string;
    readonly secondary: string;
    readonly featuresTitle: string;
    readonly features: readonly Feature[];
    readonly platformsTitle: string;
    readonly platforms: readonly Feature[];
  };
  readonly pages: Readonly<
    Record<
      PageKey,
      { readonly title: string; readonly lead: string; readonly sections: readonly Section[] }
    >
  >;
  readonly download: {
    readonly apk: string;
    readonly web: string;
    readonly stores: string;
  };
  readonly footer: {
    readonly sister: string;
    readonly sisterText: string;
    readonly source: string;
    readonly license: string;
  };
}
