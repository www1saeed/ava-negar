/**
 * Takes the add-on's store pictures (store/extension/<lang>/screenshot-1..3.png, 1280 × 800) from
 * the real add-on, and the picture on the website's download page.
 *
 *   npm run build:extension && node scripts/store-addon-pictures.mjs
 *
 * Downloads the default speech model and the punctuation model once, into a temporary profile.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const TEXT = {
  de: {
    titles: [
      'Persisch in Textfelder diktieren – offline',
      'Start über die Leiste oder mit Alt+Umschalt+A',
      'Modell wählen, Satzzeichen auf Wunsch – alles auf deinem Computer',
    ],
    form: ['Nachricht', 'An', 'Betreff', 'Text'],
  },
  en: {
    titles: [
      'Dictate Persian into text fields – offline',
      'Start from the toolbar or with Alt+Shift+A',
      'Choose a model, add punctuation if you like – all on your computer',
    ],
    form: ['Message', 'To', 'Subject', 'Text'],
  },
  fa: {
    titles: [
      'در کادرهای متنی فارسی بگویید – بدون اینترنت',
      'شروع از نوار ابزار یا با Alt+Shift+A',
      'انتخاب مدل و نشانه‌گذاری دلخواه – همه روی رایانهٔ شما',
    ],
    form: ['پیام', 'به', 'موضوع', 'متن'],
  },
};
const MESSAGE =
  'سلام سارا،\nجلسهٔ فردا ساعت ده صبح در دفتر شروع می‌شود. لطفاً گزارش ماه گذشته را هم بیاور تا با هم مرورش کنیم.';
const SITE = 'http://mail.example/';
const dirOf = (lang) => (lang === 'fa' ? 'rtl' : 'ltr');
const dataUrl = (png) => `data:image/png;base64,${png.toString('base64')}`;

const formPage = (lang) => {
  const [title, to, subject, text] = TEXT[lang].form;
  return `<!doctype html><html lang="${lang}" dir="${dirOf(lang)}"><meta charset="utf-8"><style>
    body { margin: 0; padding: 24px 32px; background: #f1f5f9; font: 18px/1.5 Vazirmatn, 'Segoe UI', sans-serif; color: #0f172a }
    h1 { font-size: 20px; margin: 0 0 16px } label { display: block; margin: 12px 0 4px; font-size: 16px; color: #475569 }
    main { background: #fff; border-radius: 20px; padding: 12px 28px 28px }
    input, textarea { box-sizing: border-box; width: 100%; font: 22px/1.9 Vazirmatn, 'Segoe UI', sans-serif; padding: 8px 16px;
      border: 1px solid #cbd5e1; border-radius: 12px; resize: none } textarea { height: 210px }
  </style><h1>✉ ${title}</h1><main>
    <label>${to}</label><input dir="ltr" value="sara@example.com">
    <label>${subject}</label><input dir="rtl" value="جلسهٔ فردا">
    <label>${text}</label><textarea dir="rtl" id="text">${MESSAGE}</textarea></main></html>`;
};

/** The picture in a frame with a title; the popup lies over it at the end corner. */
const framed = (lang, title, page, popup) => `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; width: 1280px; height: 800px; overflow: hidden; text-align: center; position: relative;
      background: linear-gradient(135deg, #2563eb, #1e3a8a); font-family: Vazirmatn, 'Segoe UI', sans-serif }
    h1 { color: #fff; font-size: 33px; margin: 0; height: 96px; line-height: 92px }
    div { position: relative; width: 1088px; height: 680px; margin: 0 auto; overflow: hidden; border-radius: 14px 14px 0 0;
      box-shadow: 0 12px 40px rgb(0 0 0 / .4) } .page { width: 1088px; display: block }
    .dim::after { content: ''; position: absolute; inset: 0; background: rgb(15 23 42 / .35) }
    .popup { position: absolute; top: 12px; right: 16px; width: 430px; border-radius: 10px; z-index: 1;
      box-shadow: 0 10px 40px rgb(0 0 0 / .5) }
  </style><h1 dir="${dirOf(lang)}">${title}</h1>
  <div class="${popup ? 'dim' : ''}"><img class="page" src="${dataUrl(page)}">${popup ? `<img class="popup" src="${dataUrl(popup)}">` : ''}</div>`;

const addon = resolve('dist/extension/chrome');
const profile = mkdtempSync(join(tmpdir(), 'ava-store-'));
let prepared = false;

for (const lang of Object.keys(TEXT)) {
  const context = await chromium.launchPersistentContext(profile, {
    locale: lang,
    channel: 'chromium',
    headless: true,
    args: [
      `--disable-extensions-except=${addon}`,
      `--load-extension=${addon}`,
      `--lang=${lang}`,
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
    env: { ...process.env, LANGUAGE: lang },
    viewport: { width: 1088, height: 680 },
    deviceScaleFactor: 1280 / 1088,
  });
  await context.route(SITE + '**', (route) =>
    route.fulfill({ contentType: 'text/html', body: formPage(lang) }),
  );
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const base = `chrome-extension://${new URL(worker.url()).host}/`;

  const options = await context.newPage();
  await options.goto(base + 'options.html');
  if (!prepared) {
    await options.locator('#allow-mic').click();
    const button = options.locator('#models li').first().locator('button').first();
    const before = await button.textContent();
    await button.click();
    await options.waitForFunction(
      (text) => {
        const now = document.querySelector('#models li button')?.textContent ?? text;
        return now !== text && !/[%٪]/.test(now);
      },
      before,
      { timeout: 180_000 },
    );
    await options.locator('#punctuation').click();
    await options.locator('#punctuation-progress').waitFor({ state: 'visible' });
    await options.locator('#punctuation-progress').waitFor({ state: 'hidden', timeout: 180_000 });
    prepared = true;
  }
  await options.waitForTimeout(800);
  const settings = await options.screenshot();

  const site = await context.newPage();
  await site.goto(SITE);
  await site.locator('#text').click();
  await site.waitForTimeout(500);
  const form = await site.screenshot();

  const popupPage = await context.newPage();
  await popupPage.setViewportSize({ width: 360, height: 330 });
  await popupPage.goto(base + 'popup.html');
  await popupPage.waitForTimeout(400);
  const popup = await popupPage.locator('body').screenshot();

  const frame = await context.newPage();
  await frame.setViewportSize({ width: 1280, height: 800 });
  const pictures = [[form], [form, popup], [settings]];
  for (const [i, [page, over]] of pictures.entries()) {
    await frame.setContent(framed(lang, TEXT[lang].titles[i], page, over));
    await frame.waitForTimeout(300);
    const png = await frame.screenshot({ scale: 'css' });
    writeFileSync(`store/extension/${lang}/screenshot-${i + 1}.png`, png);
    if (i > 0) continue;
    const webp = await frame.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: 960, height: 600 });
      canvas.getContext('2d').drawImage(image, 0, 0, 960, 600);
      return canvas.toDataURL('image/webp', 0.82).split(',')[1];
    }, dataUrl(png));
    writeFileSync(`projects/site/public/img/addon-${lang}.webp`, Buffer.from(webp, 'base64'));
  }
  await context.close();
  console.log(lang, 'done');
}
rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
