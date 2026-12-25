/**
 * Takes the app's store pictures (store/android/<lang>/images/phoneScreenshots/1..6.png,
 * 1080 × 1920) from the built web app, which has the same interface as the Android app.
 *
 *   npm run build:pages && node scripts/store-app-pictures.mjs
 *
 * Downloads the default speech model once, into a temporary profile.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { servePages } from './browser/serve-pages.mjs';

/** Folder, and the names of the buttons that are pressed. */
const LANGS = {
  fa: ['fa-IR', 'تنظیمات', 'مدل‌ها', 'واژهٔ نامطمئن بعدی', 'زبان نوشتاری'],
  de: ['de-DE', 'Einstellungen', 'Modelle', 'Nächstes unsicheres Wort', 'Schriftsprache'],
  en: ['en-US', 'Settings', 'Models', 'Next uncertain word', 'Written style'],
};
const TEXT =
  'سلام، امروز با دوستام رفتیم کتابخونه و دو تا کتاب جدید گرفتیم. جلسهٔ فردا ساعت ده صبح شروع میشه و ما نمیتونیم دیر برسیم.\n\nاین گوشی خیلی سریع‌تر از قبلیه و باطریش هم بیشتر طول میکشه.';

const pages = await servePages();
const profile = mkdtempSync(join(tmpdir(), 'ava-app-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  viewport: { width: 360, height: 640 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'block',
});
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const main = page.locator('button[aria-pressed]:has(svg.size-9), button:has(svg.size-8)').last();

/** Opens the app anew with the text, as an update of the app hands it over. */
async function open(lang) {
  await page.evaluate(
    ([code, text]) => {
      localStorage.setItem('CapacitorStorage.app.language', code);
      sessionStorage.setItem('ava.carryOver', JSON.stringify({ text, raw: text }));
    },
    [lang, TEXT],
  );
  await page.reload();
  await page.locator('.mark-unknown, [class*="mark-"]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(1200);
}

await page.goto(pages.url);
await page.locator('#transcript').waitFor();
await page.waitForTimeout(1500);
await page
  .getByRole('button', { name: /دانلود|بارگیری|Download|Laden|laden/ })
  .last()
  .click();
await page.locator('button[aria-pressed]:not([disabled]) svg.size-9').waitFor({ timeout: 180_000 });

for (const [lang, [folder, settings, models, next, written]] of Object.entries(LANGS)) {
  const take = async (n) => {
    await page.waitForTimeout(500);
    const file = `store/android/${folder}/images/phoneScreenshots/${n}.png`;
    writeFileSync(file, await page.screenshot());
  };
  const button = (name) => page.getByRole('button', { name }).first();

  await open(lang);
  await take(1);
  await button(new RegExp('^' + next)).click();
  await take(2);

  await open(lang);
  await main.click();
  await page.waitForTimeout(3500);
  await take(3);

  await open(lang);
  await button(settings).click();
  await take(4);
  await open(lang);
  await button(models).click();
  await take(5);

  await page.emulateMedia({ colorScheme: 'dark' });
  await open(lang);
  await button(written).click();
  await take(6);
  await page.emulateMedia({ colorScheme: 'light' });
  console.log(lang, 'done');
}
await context.close();
await pages.close();
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
