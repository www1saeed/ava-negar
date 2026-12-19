import { Routes } from '@angular/router';
import { LANGS, PAGES, type Lang, type SiteContent } from './content/types';
import { HomePage } from './pages/home.page';
import { Layout } from './layout';

const loadContent: Record<Lang, () => Promise<SiteContent>> = {
  fa: () => import('./content/fa').then((module) => module.FA),
  en: () => import('./content/en').then((module) => module.EN),
  de: () => import('./content/de').then((module) => module.DE),
};

/** Persian at the root, English and German under /en and /de; the same pages in every language. */
function languageRoutes(lang: Lang): Routes[number] {
  return {
    path: lang === 'fa' ? '' : lang,
    component: Layout,
    data: { lang },
    resolve: { content: loadContent[lang] },
    children: [
      { path: '', component: HomePage, data: { page: 'home' } },
      ...PAGES.map((page) => ({
        path: page,
        loadComponent:
          page === 'algorithm'
            ? () => import('./pages/algorithm.page').then((module) => module.AlgorithmPage)
            : () => import('./pages/article.page').then((module) => module.ArticlePage),
        data: { page },
      })),
    ],
  };
}

export const routes: Routes = [
  // en and de first: the Persian root route matches every path by prefix.
  ...LANGS.filter((l) => l !== 'fa').map(languageRoutes),
  languageRoutes('fa'),
  { path: '**', redirectTo: '' },
];
