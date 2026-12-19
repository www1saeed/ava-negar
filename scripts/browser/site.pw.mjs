import { expect, test } from '@playwright/test';
import { servePages } from './serve-pages.mjs';

test('published home pages work without downloading JavaScript', async ({ page }) => {
  const pages = await servePages();
  const scriptRequests = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scriptRequests.push(request.url());
  });

  try {
    for (const [path, lang, dir] of [
      ['/', 'fa', 'rtl'],
      ['/de/', 'de', 'ltr'],
      ['/en/', 'en', 'ltr'],
    ]) {
      await page.goto(new URL(path, pages.url).href);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).toHaveAttribute('dir', dir);
      await expect(page.locator('main a[href="/app/"]')).toBeVisible();
      await expect(page.locator('script:not([type="application/ld+json"])')).toHaveCount(0);
      await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
      const stylesheet = page.locator('link[rel="stylesheet"]:not(noscript link)');
      await expect(stylesheet).toHaveCount(1);
      await expect(stylesheet).toHaveAttribute('media', 'all');
      expect(await stylesheet.evaluate((link) => Boolean(link.sheet?.cssRules.length))).toBe(true);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        `https://ava.1irani.com${path}`,
      );
      const font = page.locator('head link[rel="preload"][as="font"]');
      await expect(font).toHaveCount(1);
      await expect(font).toHaveAttribute('type', 'font/woff2');
      await expect(font).toHaveAttribute('crossorigin', '');
      const subset = lang === 'fa' ? 'arabic' : 'latin';
      await expect(font).toHaveAttribute(
        'href',
        new RegExp(`^/media/vazirmatn-${subset}-400-normal-[^/]+\\.woff2$`),
      );
      const href = await font.getAttribute('href');
      const usesPreloadedFont = await stylesheet.evaluate(
        (link, fontPath) =>
          [...link.sheet.cssRules].some(
            (rule) =>
              rule.style?.getPropertyValue('font-display') === 'swap' &&
              rule.style.getPropertyValue('src').includes(fontPath.slice(1)),
          ),
        href,
      );
      expect(usesPreloadedFont).toBe(true);
      const faq = page.locator('details').first();
      await faq.locator('summary').click();
      await expect(faq).toHaveAttribute('open', '');
    }

    expect(scriptRequests).toEqual([]);
  } finally {
    await pages.close();
  }
});

test('the lazy algorithm page still runs its interactive demo', async ({ page }) => {
  const pages = await servePages();
  try {
    await page.goto(new URL('/en/algorithm/', pages.url).href);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const font = page.locator('head link[rel="preload"][as="font"]');
    await expect(font).toHaveCount(1);
    await expect(font).toHaveAttribute(
      'href',
      /^\/media\/vazirmatn-latin-400-normal-[^/]+\.woff2$/,
    );
    await page.getByRole('button', { name: /▶ Play/ }).click();
    const pause = page.getByRole('button', { name: /Pause/, exact: false }).first();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await pause.click();
    await expect(page.getByRole('button', { name: /▶ Play/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  } finally {
    await pages.close();
  }
});
