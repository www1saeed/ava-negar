export type Lang = 'fa' | 'en' | 'de';
export type PageKey = 'guide' | 'how' | 'algorithm' | 'download' | 'about' | 'privacy';

export const LANGS: readonly Lang[] = ['fa', 'en', 'de'];
export const LANGUAGE_NAMES: Readonly<Record<Lang, string>> = {
  fa: 'فارسی',
  en: 'English',
  de: 'Deutsch',
};
export const PAGES: readonly PageKey[] = [
  'guide',
  'how',
  'algorithm',
  'download',
  'about',
  'privacy',
];
/** The pages in the top navigation; the privacy policy is linked in the footer. */
export const NAV_PAGES: readonly PageKey[] = ['guide', 'how', 'algorithm', 'download', 'about'];

/** Path prefix of a language: Persian is the default at the root. */
export const langPrefix = (lang: Lang) => (lang === 'fa' ? '/' : `/${lang}/`);

export const LINKS = {
  app: '/app/',
  repo: 'https://github.com/www1saeed/ava-negar',
  releases: 'https://github.com/www1saeed/ava-negar/releases/latest',
  /** The newest stable APK itself (the release workflow attaches it under this fixed name). */
  apk: 'https://github.com/www1saeed/ava-negar/releases/latest/download/ava-negar.apk',
  issues: 'https://github.com/www1saeed/ava-negar/issues',
  negar: 'https://negar.1irani.com/',
  author: 'https://1saeed.com/',
  negarRepo: 'https://github.com/www1saeed/negar',
  sherpa: 'https://github.com/k2-fsa/sherpa-onnx',
} as const;

/** The add-on's store pages in the reader's language, by browser; each has a logo in public/img. */
export const addonLinks = (lang: Lang) => [
  {
    browser: 'Chrome',
    logo: '/img/chrome.svg',
    store: 'Chrome Web Store',
    url: `https://chromewebstore.google.com/detail/mnofgaomjnnadjpkkkebpfkfnjmfablf?hl=${lang}`,
  },
  {
    browser: 'Edge',
    logo: '/img/edge.svg',
    store: 'Edge Add-ons',
    url: `https://microsoftedge.microsoft.com/addons/detail/eidddpadcelcgigafagghpahojpabnop?hl=${lang}`,
  },
  {
    browser: 'Firefox',
    logo: '/img/firefox.svg',
    store: 'Firefox Add-ons',
    url: `https://addons.mozilla.org/${lang === 'en' ? 'en-US' : lang}/firefox/addon/ava/`,
  },
];

/**
 * Whether a signed APK is on the releases page (since v0.1.0). While false, the download page says
 * the APK is coming instead of linking to a missing page.
 */
export const APK_RELEASED = true;

/** The page a path shows: one of PAGES, or '' for the home page. */
export function pageOf(path: string): PageKey | '' {
  const last = path.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '';
  return (PAGES as readonly string[]).includes(last) ? (last as PageKey) : '';
}

/** One block of an article: a heading with paragraphs, a list and/or numbered steps. */
export interface Section {
  readonly title: string;
  readonly paragraphs?: readonly string[];
  readonly list?: readonly string[];
  readonly steps?: readonly string[];
}

export interface Question {
  readonly q: string;
  readonly a: string;
}

export interface Feature {
  readonly title: string;
  readonly text: string;
}

/** Everything the website says, in one language. Each language must fill every field. */
export interface SiteContent {
  readonly lang: Lang;
  readonly dir: 'rtl' | 'ltr';
  readonly siteName: string;
  readonly nav: Readonly<Record<'home' | PageKey, string>> & { readonly openApp: string };
  readonly home: {
    readonly title: string;
    readonly tagline: string;
    /** The search-result snippet (meta description), about 150 characters. */
    readonly description: string;
    readonly intro: string;
    readonly primary: string;
    readonly firstRun: string;
    readonly secondary: string;
    readonly featuresTitle: string;
    readonly features: readonly Feature[];
    readonly platformsTitle: string;
    readonly platforms: readonly Feature[];
    readonly faqTitle: string;
    readonly faq: readonly Question[];
  };
  readonly pages: Readonly<
    Record<
      PageKey,
      { readonly title: string; readonly lead: string; readonly sections: readonly Section[] }
    >
  >;
  readonly download: {
    readonly apk: string;
    /** Link to the release page: all files, the checksums and the release notes. */
    readonly apkRelease: string;
    readonly apkPending: string;
    readonly web: string;
    readonly stores: string;
    /** iPhone and iPad install the PWA from Safari: shown prominently on the download page. */
    readonly iosTitle: string;
    readonly iosLead: string;
    readonly iosSteps: readonly string[];
    /** Installing the APK from the website, step by step. */
    readonly androidTitle: string;
    readonly androidLead: string;
    readonly androidSteps: readonly string[];
  };
  /** The browser add-on, in the stores of Chrome, Edge and Firefox. */
  readonly addon: {
    readonly title: string;
    readonly lead: string;
    readonly steps: readonly string[];
    /** Text for the screenshot. */
    readonly imageAlt: string;
    /** Whose logos these are. */
    readonly trademarks: string;
    /** Link from the home page to the steps. */
    readonly more: string;
  };
  readonly footer: {
    readonly privacy: string;
    readonly sister: string;
    readonly sisterText: string;
    readonly source: string;
    readonly license: string;
    /** Before the author's name, e.g. "Made by"; may be empty. */
    readonly madeBy: string;
    readonly author: string;
  };
}
