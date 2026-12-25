import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { servePages } from './serve-pages.mjs';

const appTest = test.extend({
  pages: async ({}, use) => {
    const pages = await servePages();
    try {
      await use(pages);
    } finally {
      await pages.close();
    }
  },
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
]) {
  appTest(
    `settings are reachable by keyboard at ${viewport.width}px`,
    async ({ page, pages, browserName }) => {
      await page.setViewportSize(viewport);
      await page.goto(pages.url);
      const settings = page.getByRole('button', { name: 'Settings', exact: true });
      await expect(settings).toBeVisible();
      const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
      for (let attempt = 0; attempt < 20; attempt++) {
        if (await settings.evaluate((element) => element === document.activeElement)) break;
        await page.keyboard.press(tab);
      }
      await expect(settings).toBeFocused();
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeFocused();
      await page.keyboard.press(tab);
      await expect
        .poll(() => dialog.evaluate((element) => element.contains(document.activeElement)))
        .toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(settings).toBeFocused();
    },
  );
}

appTest('remembers the selected model and exports learned corrections', async ({ page, pages }) => {
  await page.goto(pages.url);
  const models = page.getByRole('button', { name: 'Models', exact: true });
  await models.click();
  const rizeh = page.getByRole('radio', { name: 'Shenava Rizeh' });
  await rizeh.check();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.reload();
  await models.click();
  await expect(rizeh).toBeChecked();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();

  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await settings.getByLabel('Import', { exact: true }).setInputFiles({
    name: 'corrections.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ موزوع: 'موضوع' })),
  });
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    settings.getByRole('button', { name: 'Export', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('ava-negar-corrections.json');
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'));
  expect(exported).toMatchObject({
    format: 'pinglish-corrections',
    version: 1,
    entries: [{ key: 'موزوع', value: 'موضوع' }],
  });
});

appTest('a small screen shows all tools without scrolling', async ({ page, pages }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(pages.url);
  // The fullest state: a text with words in doubt, and the notice about the missing model.
  await expect(page.locator('#transcript')).toBeEditable();
  await page.evaluate(() => {
    sessionStorage.setItem('ava.carryOver', JSON.stringify({ text: 'خاست برود', raw: 'خاست' }));
  });
  await page.reload();
  // The word lists load first, which takes some seconds in WebKit.
  await expect(page.getByRole('button', { name: /^Next/ })).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  // Some WebKit builds cannot store models and say so instead.
  await expect(page.getByText('Checking the model')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toBeInViewport({ ratio: 1 });
  for (const name of ['Persian keyboard', 'Written style', 'Compare', 'Copy', 'Clear']) {
    const button = page.getByRole('button', { name, exact: true });
    // Hit at its centre: neither below the screen nor under the action bar.
    expect(
      await button.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }),
      name,
    ).toBe(true);
  }
  // The labels are of another length in the other languages; the row must not wrap.
  for (const [language, compare] of [
    ['de', 'Vergleich'],
    ['fa', 'مقایسه'],
  ]) {
    await page.evaluate(
      (code) => localStorage.setItem('CapacitorStorage.app.language', code),
      language,
    );
    await page.reload();
    await expect(page.getByRole('button', { name: compare, exact: true })).toBeVisible();
    await expect(page.locator('.mark-uncertain').first()).toBeAttached({ timeout: 20_000 });
    const tops = await page
      .locator('.btn-tool')
      .evaluateAll((all) => all.map((element) => element.getBoundingClientRect().top));
    expect(tops, language).toEqual([tops[0], tops[0]]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

appTest('keeps the editor text over a reload until it is cleared', async ({ page, pages }) => {
  await page.goto(pages.url);
  const editor = page.locator('#transcript');
  await editor.fill('سلام دنیا');
  // Right away, before the half second after which a draft is saved.
  await page.reload();
  await expect(editor).toHaveValue('سلام دنیا');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(editor).toHaveValue('');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  await expect(editor).toHaveValue('');
});

/** The service worker controls the page and has the whole app: until then visits can hang. */
async function untilCached(page, pages) {
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), {
      timeout: 20_000,
    })
    .toBe(true);
  // Registration can claim the page before Angular finishes caching this version.
  const manifest = await (await fetch(new URL('ngsw.json', pages.url))).json();
  const prefetched = manifest.assetGroups
    .filter((group) => group.installMode === 'prefetch')
    .flatMap((group) => group.urls);
  expect(prefetched).toContain('/app/index.html');
  await expect
    .poll(
      () =>
        page.evaluate(async (urls) => {
          await fetch('index.html');
          const entries = await Promise.all(urls.map((url) => caches.match(url)));
          return urls.filter((_, index) => !entries[index]);
        }, prefetched),
      // Angular spreads the caching over time: over 2 s on a fast computer, more on CI.
      { timeout: 20_000 },
    )
    .toEqual([]);
}

appTest(
  'offers audio that another app shares with the installed app',
  async ({ page, pages, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari has no share_target.');
    test.slow(); // Caching alone may take 20 s on CI.
    await page.goto(pages.url);
    await untilCached(page, pages);
    // As the browser does it: a form posted to the address in the manifest.
    const manifest = await (await fetch(new URL('manifest.webmanifest', pages.url))).json();
    const { action, enctype, params } = manifest.share_target;
    const share = async (files) => {
      await page.evaluate(
        ([action, enctype, name]) => {
          document.body.innerHTML = `<form method="post"><input type="file" multiple></form>`;
          const form = document.querySelector('form');
          Object.assign(form, { action, enctype });
          form.querySelector('input').name = name;
        },
        [action, enctype, params.files[0].name],
      );
      await page.locator('input').setInputFiles(files);
      await Promise.all([
        // Not the address: it is the same before.
        page.waitForEvent('load'),
        page.evaluate(() => document.querySelector('form').submit()),
      ]);
    };
    const audio = (name) => ({ name, mimeType: 'audio/ogg', buffer: Buffer.from('OggS') });
    await share([audio('پیام ۱.ogg'), audio('two.ogg')]);
    await expect(page.getByText('پیام ۱.ogg')).toBeVisible();
    await page.getByRole('button', { name: 'Not now', exact: true }).click();
    await expect(page.getByText('two.ogg')).toBeVisible();

    // Another share and a reload do not lose the one that still waits.
    await share([audio('three.ogg')]);
    await expect(page.getByText('two.ogg')).toBeVisible();
    await page.reload();
    await expect(page.getByText('two.ogg')).toBeVisible();
    await page.getByRole('button', { name: 'Not now', exact: true }).click();
    await expect(page.getByText('three.ogg')).toBeVisible();
    await page.getByRole('button', { name: 'Not now', exact: true }).click();
    const waiting = () =>
      page.evaluate(async () => (await (await caches.open('shared-audio')).keys()).length);
    await expect.poll(waiting).toBe(0);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
    await expect(page.getByText('three.ogg')).toBeHidden();

    // Nothing usable in it: said instead of silence.
    await share([]);
    await expect(page.getByRole('alert').first()).not.toBeEmpty();
  },
);

const offlineTest = test.extend({
  profile: async ({}, use) => {
    const profile = await mkdtemp(join(tmpdir(), 'ava-pwa-'));
    try {
      await use(profile);
    } finally {
      await rm(profile, { recursive: true, force: true, maxRetries: 3 });
    }
  },
});

offlineTest(
  'launches the cached PWA in a new browser process with the origin stopped',
  async ({ playwright, browserName, profile }) => {
    test.skip(
      browserName !== 'chromium',
      'Installability diagnostics use the Chromium DevTools API.',
    );
    const pages = await servePages();
    const launchOptions = { channel: 'chromium', locale: 'en-US' };
    let context;

    try {
      context = await playwright.chromium.launchPersistentContext(profile, launchOptions);
      const [page] = context.pages();
      await page.goto(pages.url);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await untilCached(page, pages);

      const session = await context.newCDPSession(page);
      await expect
        .poll(async () => (await session.send('Page.getInstallabilityErrors')).installabilityErrors)
        .toEqual([]);
      await context.close();
      context = undefined;
    } finally {
      try {
        await context?.close();
      } finally {
        await pages.close();
      }
    }

    context = await playwright.chromium.launchPersistentContext(profile, {
      ...launchOptions,
      offline: true,
    });
    try {
      const [page] = context.pages();
      const navigation = await page.goto(pages.url);
      expect(navigation?.fromServiceWorker()).toBe(true);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(
        page.getByText('The Persian model is not on this device yet.', { exact: false }),
      ).toBeVisible();
      await expect(page.getByRole('textbox').first()).toBeEditable();
    } finally {
      await context.close();
    }
  },
);
