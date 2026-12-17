import { Routes } from '@angular/router';
import { LANGS, PAGES, type Lang } from './content';
import { AlgorithmPage } from './pages/algorithm.page';
import { ArticlePage } from './pages/article.page';
import { HomePage } from './pages/home.page';
import { Layout } from './layout';

/** Persian at the root, English and German under /en and /de; the same pages in every language. */
function languageRoutes(lang: Lang): Routes[number] {
  return {
    path: lang === 'fa' ? '' : lang,
    component: Layout,
    data: { lang },
    children: [
      { path: '', component: HomePage, data: { page: 'home' } },
      ...PAGES.map((page) => ({
        path: page,
        component: page === 'algorithm' ? AlgorithmPage : ArticlePage,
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
