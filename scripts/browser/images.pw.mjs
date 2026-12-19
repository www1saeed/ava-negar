import { expect, test } from '@playwright/test';
import { servePages } from './serve-pages.mjs';

for (const [width, scale, heroWidth, logoWidth] of [
  [1280, 1, 220, 32],
  [390, 1.75, 440, 64],
  [390, 3, 512, 96],
]) {
  test.describe(`website images at ${width}px and DPR ${scale}`, () => {
    test.use({ viewport: { width, height: 900 }, deviceScaleFactor: scale });

    test('selects WebP variants and stays below 30 KB', async ({ page }) => {
      const pages = await servePages();
      const downloads = [];
      page.on('response', (response) => {
        if (response.request().resourceType() === 'image') downloads.push(response);
      });
      try {
        await page.goto(new URL('/', pages.url).href);
        const hero = page.locator('main img').first();
        const logo = page.locator('header img');
        await expect(hero).toHaveAttribute('fetchpriority', 'high');
        await expect(hero).not.toHaveAttribute('loading', 'lazy');
        for (const [image, name, size, layoutWidth] of [
          [hero, 'hero', heroWidth, '220'],
          [logo, 'logo', logoWidth, '32'],
        ]) {
          await expect(image).toHaveAttribute('width', layoutWidth);
          await expect(image).toHaveAttribute('height', layoutWidth);
          await expect
            .poll(() => image.evaluate((img) => img.complete && new URL(img.currentSrc).pathname))
            .toBe(`/img/${name}-${size}.webp`);
        }
        const contentPaths = downloads
          .map((response) => new URL(response.url()).pathname)
          .filter((path) => /^\/img\/(hero|logo)-/.test(path));
        expect(contentPaths.sort()).toEqual([
          `/img/hero-${heroWidth}.webp`,
          `/img/logo-${logoWidth}.webp`,
        ]);
        const sizes = await Promise.all(
          downloads.map(async (response) => (await response.body()).length),
        );
        expect(sizes.reduce((total, size) => total + size, 0)).toBeLessThan(30_000);
      } finally {
        await pages.close();
      }
    });
  });
}
