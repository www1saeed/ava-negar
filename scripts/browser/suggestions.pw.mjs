import { expect, test } from '@playwright/test';
import { servePages } from './serve-pages.mjs';

// Without the service worker: after the reload it would control the page while it still prefetches
// the app (the context model chunks included), and WebKit then starts the suggestion worker only
// once that is done, often after the 5 s these checks wait. The cached PWA is tested below.
test.use({ serviceWorkers: 'block' });

test('marks unknown words and lets users type a correction for a known word', async ({ page }) => {
  const pages = await servePages();
  const unknown = 'گرتاشیف';
  const known = 'خانه';
  const sample = unknown + ' ' + known;
  try {
    await page.goto(pages.url);
    const editor = page.locator('#transcript');
    // The page reads the carried-over text once on start; wait until it has started, or it would
    // take the text below before the reload.
    await expect(editor).toBeVisible();
    // Restore machine text through the update flow. Direct typing deliberately stays unmarked.
    await page.evaluate((text) => {
      sessionStorage.setItem('ava.carryOver', JSON.stringify({ text, raw: text }));
    }, sample);
    await page.reload();
    await expect(editor).toHaveValue(sample);
    const mark = page.locator('.mark-unknown').filter({ hasText: unknown });
    await expect(mark).toHaveCount(1);

    const settings = page.getByRole('button', { name: 'Settings', exact: true });
    await settings.click();
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    const few = dialog.getByRole('radio', { name: /Only words in doubt/ });
    await few.check();
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(mark).toHaveCount(0);

    // Select a caret position inside the known word, independent of RTL text geometry.
    await editor.evaluate(
      (input, offset) => {
        input.focus();
        input.setSelectionRange(offset, offset);
      },
      sample.indexOf(known) + 1,
    );
    const toolbar = page.getByRole('toolbar', { name: /خانه/ });
    await toolbar.getByRole('button', { name: /Type a replacement/ }).click();
    const field = page.getByRole('textbox', { name: /Type a replacement/ });
    await field.fill('کتاب');
    await field.press('Enter');
    await expect(editor).toHaveValue(unknown + ' کتاب');

    // The suggestion pass commits learned corrections after its debounce.
    await settings.click();
    await expect(dialog.getByText('One learned correction.', { exact: true })).toBeVisible();
    await page.reload();
    await settings.click();
    await expect(few).toBeChecked();
    await expect(dialog.getByText('One learned correction.', { exact: true })).toBeVisible();
  } finally {
    await pages.close();
  }
});

test.describe('in the cached PWA', () => {
  test.use({ serviceWorkers: 'allow' });

  test('starts the suggestion worker from the cache while offline', async ({ page, context }) => {
    const pages = await servePages();
    const unknown = 'گرتاشیف';
    const sample = unknown + ' خانه';
    try {
      await page.goto(pages.url);
      await expect(page.locator('#transcript')).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);
      // Wait until Angular has cached every prefetched file, the worker and its chunks included.
      const manifest = await (await fetch(new URL('ngsw.json', pages.url))).json();
      const prefetched = manifest.assetGroups
        .filter((group) => group.installMode === 'prefetch')
        .flatMap((group) => group.urls);
      expect(prefetched.some((url) => /\/worker-[^/]*\.js$/.test(url))).toBe(true);
      await expect
        .poll(
          () =>
            page.evaluate(async (urls) => {
              const entries = await Promise.all(urls.map((url) => caches.match(url)));
              return urls.filter((_, index) => !entries[index]);
            }, prefetched),
          { timeout: 30_000 },
        )
        .toEqual([]);

      await page.evaluate((text) => {
        sessionStorage.setItem('ava.carryOver', JSON.stringify({ text, raw: text }));
      }, sample);
      // A worker that fails to start would fall back to the main thread and still mark the word.
      const workers = [];
      page.on('worker', (worker) => workers.push(worker));
      await context.setOffline(true);
      const navigation = await page.reload();
      expect(navigation?.fromServiceWorker()).toBe(true);
      await expect(page.locator('#transcript')).toHaveValue(sample);
      await expect(page.locator('.mark-unknown').filter({ hasText: unknown })).toHaveCount(1);
      const worker = workers.find((each) => /\/worker-[^/]*\.js$/.test(each.url()));
      expect(worker).toBeDefined();
      // Answers only once its script has loaded and run, with the origin offline.
      expect(await worker.evaluate(() => self.name)).toBe('suggester');
    } finally {
      await context.setOffline(false);
      await pages.close();
    }
  });
});
