import { expect, test } from '@playwright/test';
import { servePages } from './serve-pages.mjs';

// Without the service worker: after the reload it would control the page while it still prefetches
// the app (the context model chunks included), and WebKit then starts the suggestion worker only
// once that is done, often after the 5 s these checks wait. Offline use is tested in app.pw.mjs.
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
