<div dir="rtl" lang="fa">

# آوا نگار – AVA Negar

[English](../README.md) · [Deutsch](README.de.md) · **فارسی**

تبدیل گفتار فارسی به نوشتار، کاملاً آفلاین: صحبت کنید، متن روی خود دستگاه ساخته می‌شود و
[نگار](https://github.com/www1saeed/negar) آن را خودکار ویرایش می‌کند (قواعد ویراستار: نیم‌فاصله،
حروف فارسی به‌جای عربی، نشانه‌گذاری، ارقام). بدون سرویس ابری و بدون CDN؛ برنامه در حالت پرواز هم
کار می‌کند.

وضعیت: **نسخهٔ ۰٫۱٫۰ در حال ساخت**. در مرورگر، برنامه sherpa-onnx را به‌صورت WebAssembly اجرا می‌کند و
روی اندروید با [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) و یک مدل فارسی
([#8](https://github.com/www1saeed/ava-negar/issues/8)). نسخهٔ اندروید در CI ساخته می‌شود ولی هنوز
روی دستگاه واقعی آزموده نشده است. برنامه‌ریزی:
[milestones](https://github.com/www1saeed/ava-negar/milestones).

وب‌سایت و نسخهٔ برخط: **https://ava.1irani.com** (راهنما، چگونگی کار، دانلود؛ برنامه در
[`/app/`](https://ava.1irani.com/app/)). پروژهٔ خواهر: [نگار](https://negar.1irani.com/)، مبدل پینگلیش به
فارسی.

## فناوری‌ها

| بخش            | انتخاب                                                                          |
| -------------- | ------------------------------------------------------------------------------- |
| زبان           | TypeScript 6 (`strict`)                                                         |
| رابط کاربری    | Angular 22 (standalone، zoneless، signals، `@if`/`@for`، `inject()`)            |
| ظاهر           | Tailwind CSS 4، راست‌به‌چپ، قلم وزیرمتن به‌صورت محلی از `@fontsource/vazirmatn` |
| موبایل         | Capacitor 9 (اول اندروید، iOS آماده‌سازی شده)                                   |
| بازشناسی گفتار | افزونهٔ اختصاصی `capacitor-offline-asr` با sherpa-onnx 2.0.4                     |
| آزمون و بررسی  | Vitest (با `ng test`)، ESLint، Prettier                                         |

## معماری (شش‌ضلعی)

</div>

```
src/app/
├─ core/
│  ├─ domain/            ports, framework-free (enforced by an ESLint rule)
│  │  ├─ audio-file-picker.ts       AudioFilePicker
│  │  ├─ speech-model-manager.ts    SpeechModelManager
│  │  ├─ speech-to-text-engine.ts   SpeechToTextEngine
│  │  └─ text-normalizer.ts         TextNormalizer, NegarOptions
│  └─ di/                InjectionTokens + provideAvaNegar({ asr })
├─ infrastructure/
│  ├─ negar/             NegarNormalizerAdapter (on top of @1irani/negar)
│  ├─ asr/               model catalog, engines, model management
│  └─ platform/          copy / share, audio file picker, settings store
├─ features/transcriber/ main screen
└─ features/settings/    model settings
plugins/capacitor-offline-asr/   local Capacitor plugin
```

<div dir="rtl" lang="fa">

لایهٔ `core/domain` فقط رابط‌ها (port) را دارد و به Angular و Capacitor وابسته نیست؛ قاعدهٔ ESLint
این را تضمین می‌کند. توکن‌های DI عبارت‌اند از `SPEECH_TO_TEXT_ENGINE`، `SPEECH_MODEL_MANAGER`،
`TEXT_NORMALIZER` و `AUDIO_FILE_PICKER`. فایل [`app.config.ts`](../src/app/app.config.ts) موتور را
انتخاب می‌کند؛ مقدار پیش‌فرض `auto` روی اندروید و iOS موتور بومی و در مرورگر موتور WebAssembly را
به کار می‌گیرد (و اگر مرورگر OPFS، Worker یا WebAssembly نداشته باشد، موتور شبیه‌سازی‌شده را)؛ `mock`
برای آزمون‌ها و کار روی رابط کاربری است.

### مسیر پردازش

</div>

```
microphone (16 kHz, mono, PCM16) → SpeechToTextEngine → raw text → NegarNormalizerAdapter → text
```

<div dir="rtl" lang="fa">

`NegarNormalizerAdapter` این مراحل را به ترتیب اجرا می‌کند و هر کدام در `NegarOptions` قابل خاموش
کردن است:

1. `fixCharacters`: ي←ی، ك←ک، ة←ه، ارقام عربی ← فارسی (نگار)
2. `fixSpacing`: فاصله‌های تکراری، پیرایش سطرها
3. `fixDigits`: ارقام لاتین ← ۰–۹، جداکنندهٔ اعشار `٫` و هزارگان `٬` (نگار)
4. `fixHalfSpaces`: می/نمی‌، ‌ها/‌های، ‌تر/‌ترین، ‌ام/‌ای پس از های بیان‌نشده
5. `fixPunctuation`: `, ; ? %` ← `، ؛ ؟ ٪` پس از متن فارسی، فاصله‌گذاری نشانه‌ها
6. پاک‌سازی نیم‌فاصله (نگار): حذف نیم‌فاصله پس از حروف جدانویس (`دیوار‌ها` ← `دیوارها`)

قواعد املایی و ویراستاری از بستهٔ npm [`@1irani/negar`](https://github.com/www1saeed/negar/tree/main/packages/core)
(MIT، بدون وابستگی) می‌آیند؛ آداپتر فقط ترتیب و مراحل فعال را تعیین می‌کند.

## راه‌اندازی

پیش‌نیازها: Node.js نسخهٔ ۲۲ به بالا و npm 11. برای اندروید همچنین JDK 21 و Android Studio با SDK 37.

</div>

```powershell
npm install
npm start            # http://localhost:4200
```

<div dir="rtl" lang="fa">

## فرمان‌ها

| فرمان                 | کاربرد                                       |
| --------------------- | -------------------------------------------- |
| `npm start`           | سرور توسعه                                   |
| `npm run build`       | ساخت نسخهٔ نهایی در `dist/ava/browser`        |
| `npm test`            | اجرای آزمون‌ها (Vitest)                      |
| `npm run start:site`  | سرور توسعهٔ وب‌سایت (درگاه ۴۲۰۱)              |
| `npm run build:site`  | ساخت وب‌سایت پیش‌رندرشده در `dist/site`      |
| `npm run build:pages` | وب‌سایت و برنامه زیر `/app/` در `dist/pages` |
| `npm run test:watch`  | آزمون‌ها در حالت پایش                        |
| `npm run lint`        | ESLint                                       |
| `npm run format`      | Prettier                                     |
| `npm run cap:sync`    | ساخت و `npx cap sync android`                |
| `npm run android`     | مانند بالا، سپس باز کردن Android Studio      |

پس از هر تغییر در کد وب یا افزونه‌ها باید `npx cap sync android` را اجرا کنید.

## CI و انتشار

**CI** ([`ci.yml`](../.github/workflows/ci.yml)) روی هر Pull Request (روی نتیجهٔ ادغام با شاخهٔ
مقصد)، روی push به `main` و به‌صورت دستی اجرا می‌شود:

- وب: `npm ci`، lint، بررسی Prettier، آزمون‌ها، ساخت
- اندروید: `npx cap sync android` و `./gradlew assembleDebug`؛ فایل APK اشکال‌زدایی ۱۴ روز با نام
  `ava-negar-debug-apk` کنار اجرای workflow می‌ماند

**انتشار** ([`release.yml`](../.github/workflows/release.yml)): یک تگ به شکل `vMAJOR.MINOR.PATCH`
(مثلاً `v0.1.0`، یا پیش‌انتشار `v0.1.0-rc.1`) فایل‌های APK و AAB امضاشده را می‌سازد و همراه با
`SHA256SUMS.txt` به یک GitHub Release پیوست می‌کند.

- `versionName` همان تگ بدون `v` است و `versionCode` برابر `MAJOR·10000 + MINOR·100 + PATCH`
- بدون keystore، `assembleRelease` محلی بدون امضا ساخته می‌شود

یک بار یک keystore بسازید و آن را به‌صورت secret در مخزن ذخیره کنید (Settings ← Secrets and
variables ← Actions). keystore را با دقت نگه دارید؛ بدون آن نمی‌توان به‌روزرسانی‌ها را امضا کرد.
فرمان‌های لازم در [نسخهٔ انگلیسی](../README.md#ci-and-releases) آمده است.

## مدل‌ها

بازشناسی با [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) انجام می‌شود. مدل‌ها در
[`asr-models.ts`](../src/app/infrastructure/asr/asr-models.ts) (`ASR_MODEL_CATALOG`) با نشانی،
SHA-256 و اندازهٔ هر فایل تعریف شده‌اند. با دکمهٔ **«مدل‌ها»** در بالای صفحه می‌توانید مدل فعال را
انتخاب کنید (انتخاب ذخیره می‌شود)، آن را دانلود کنید، بدون اینترنت از یک پوشه وارد کنید یا حذف کنید.

| مدل                            | نوع      | اندازه       | خطای واژه (golden / FLEURS-fa) | مجوز             |
| ------------------------------ | -------- | ------------ | ------------------------------ | ---------------- |
| `FA_SHENAVA_KOOCHIK` (پیش‌فرض) | NeMo CTC | ~۱۳۲ مگابایت | ۷٫۵٪ / ۱۰٫۶٪                   | **cc-by-nc-4.0** |
| `FA_SHENAVA_RIZEH`             | NeMo CTC | ~۳۸ مگابایت  | ۱۲٫۱٪ / ۱۴٫۵٪                  | **cc-by-nc-4.0** |
| `WHISPER_SMALL_FA`             | Whisper  | ~۳۷۵ مگابایت | برای فارسی به‌مراتب ضعیف‌تر    | MIT              |

**دربارهٔ مجوز:** خروجی‌های sherpa-onnx مدل‌های شنوا در Hugging Face با مجوز cc-by-nc-4.0 (فقط
غیرتجاری) علامت خورده‌اند؛ مدل پایهٔ `Reza2kn/Shenava-Koochik-v1.0` مجوز apache-2.0 دارد. پیش از
انتشار تجاری باید این موضوع روشن شود. صفحهٔ تنظیمات مدل‌های غیرتجاری را مشخص می‌کند.

### نصب، وارد کردن و حذف

- **دانلود:** فقط یک بار؛ دانلود قطع‌شده ادامه پیدا می‌کند و اندازه و SHA-256 بررسی می‌شود.
- **وارد کردن بدون اینترنت:** «وارد کردن از پوشه» پنجرهٔ انتخاب پوشهٔ سیستم را باز می‌کند. پوشه باید
  فایل‌ها را دقیقاً با نام‌های فهرست مدل داشته باشد (مثلاً `model.int8.onnx` و `tokens.txt`). هر
  فایل هنگام رونوشت از نظر اندازه و SHA-256 بررسی می‌شود؛ اگر فایلی نباشد یا چکیده نخواند، هیچ
  چیزی نصب نمی‌شود.
- **حذف:** دو بار بزنید («حذف» و سپس «حذف قطعی؟»). در حین ضبط یا تبدیل، انتخاب مدل قفل است.

| چه چیزی | اندروید                                                  | از دید Capacitor              |
| ------- | -------------------------------------------------------- | ----------------------------- |
| مدل‌ها  | `/data/data/org.avanegar.app/files/models/<model-id>/`   | `Directory.Data/models/<id>/` |
| ضبط‌ها  | `/data/data/org.avanegar.app/cache/recordings/rec-*.wav` | `Directory.Cache/recordings/` |

## زبان رابط و صفحهٔ درباره

رابط برنامه به فارسی (پیش‌فرض)، انگلیسی و آلمانی در دسترس است؛ فهرست زبان در سرصفحه است. در نخستین
اجرا برنامه از زبان مرورگر یا سیستم پیروی می‌کند (اگر هیچ‌کدام از این سه نبود، فارسی) و سپس انتخاب
شما ذخیره می‌شود (Capacitor Preferences).

- متن‌ها در واژه‌نامه‌های نوع‌دار `src/app/core/i18n/{fa,en,de}.ts` هستند؛ `fa.ts` مرجع است و نوع
  `Messages` نمی‌گذارد متنی جا بیفتد. `I18n` آن‌ها را هنگام اجرا، بدون بارگذاری دوباره و بدون ساخت
  جداگانه برای هر زبان، عوض می‌کند و `lang`، `dir` و عنوان صفحه را تنظیم می‌کند.
- اعداد با ارقام همان زبان نمایش داده می‌شوند (`Intl.NumberFormat`) و کدهای خطای مدل در
  `I18n.errorText()` به متن زبان رابط تبدیل می‌شوند.
- ویرایشگر، صفحه‌کلید و نوار نویسه‌ها در همهٔ زبان‌ها فارسی و راست‌به‌چپ می‌مانند.
- دکمهٔ «درباره» در سرصفحه صفحهٔ درباره را باز می‌کند: نسخه (از `package.json`)، توضیحی کوتاه،
  پیوند وب‌سایت به زبان رابط، نگار، کد منبع، گزارش اشکال و مجوزها.

## نوشتن فارسی

برای ویرایش متن به حروف فارسی، نیم‌فاصله (ZWNJ)، ارقام فارسی و نشانه‌ها نیاز است.
`src/app/features/keyboard` به هر دستگاه ابزار مناسب خودش را می‌دهد:

| کجا                         | چه                                                                       |
| --------------------------- | ------------------------------------------------------------------------ |
| مرورگر روی رایانه           | صفحه‌کلید روی صفحه (ISIRI 9147)؛ و اگر بخواهید صفحه‌کلید رایانه به فارسی |
| گوشی، تبلت و برنامهٔ اندروید | نوار باریک بالای صفحه‌کلید دستگاه: نیم‌فاصله، « » ؟ ، ؛ ـ و تبدیل ارقام  |

- نشانگر درشت (`(pointer: coarse)`) یا برنامهٔ بومی، نوار را برمی‌گزیند؛ Gboard و دیگر صفحه‌کلیدهای
  دستگاه حروف فارسی را به‌خوبی دارند، پس آنجا صفحه‌کلید کامل نمی‌آید.
- کلیدها با فرمان ویرایش خود مرورگر (`insertText`) می‌نویسند؛ مکان‌نما، متن برگزیده و واگرد مانند
  صفحه‌کلید واقعی رفتار می‌کنند و تمرکز در ویرایشگر می‌ماند (صفحه‌کلید دستگاه باز می‌ماند).
  صفحه‌کلید رایانه از راه `KeyboardEvent.code` نگاشت می‌شود و با هر چینش سیستمی کار می‌کند؛
  میان‌برهای Ctrl، Alt و Meta دست‌نخورده می‌مانند.
- گزینه‌ها ذخیره می‌شوند (Capacitor Preferences).

## نسخهٔ وب (PWA)

نسخهٔ نهایی وب یک PWA قابل نصب است ([#13](https://github.com/www1saeed/ava-negar/issues/13)): فایل
[`manifest.webmanifest`](../public/manifest.webmanifest) (نام فارسی، راست‌به‌چپ، آیکون‌های اختصاصی)
و Service Worker انگولار ([`ngsw-config.json`](../ngsw-config.json)). در نخستین بازدید، برنامه و
قلم وزیرمتن ذخیره می‌شوند و پس از آن برنامه بدون اینترنت باز می‌شود. Service Worker فقط در نسخهٔ نهایی
در مرورگر فعال است، نه در `ng serve` و نه در برنامهٔ اندروید.

**مدل‌های گفتار در مرورگر** در فضای خصوصی فایل‌های مرورگر (OPFS) ذخیره می‌شوند
([`opfs-speech-model-manager.ts`](../src/app/infrastructure/asr/opfs-speech-model-manager.ts)). پنجرهٔ
مدل‌ها آن‌ها را یک بار از Hugging Face دانلود می‌کند یا بدون اینترنت از یک پوشه وارد می‌کند (انتخاب
پوشه؛ و اگر مرورگر آن را نداشته باشد، انتخاب فایل‌ها). هر فایل همان هنگام خوانده شدن با SHA-256 آن
بررسی می‌شود، پس فایل‌های بزرگ هرگز یک‌جا در حافظه نمی‌مانند. مدل تنها وقتی نصب‌شده به شمار می‌آید که
همهٔ فایل‌هایش بررسی شده باشند، و تلاش ناموفق چیزی بر جا نمی‌گذارد. برنامه از مرورگر می‌خواهد این فضا
را پایدار نگه دارد.

**بازشناسی گفتار در مرورگر** همان sherpa-onnx است که به WebAssembly ترجمه شده و در یک Web Worker اجرا
می‌شود ([`public/asr/sherpa-worker.js`](../public/asr/sherpa-worker.js)): همان مدل‌ها و همان نتیجه‌ها
مثل اندروید، و هیچ چیز از دستگاه بیرون نمی‌رود. صدای ضبط‌شده و فایل‌های صوتی را خود مرورگر رمزگشایی و
به ۱۶ کیلوهرتز تک‌کاناله تبدیل می‌کند؛ صدای طولانی در تکه‌هایی حداکثر ۳۰ ثانیه‌ای و در آرام‌ترین نقطه
بریده می‌شود تا واژه‌ها کمتر نصفه بمانند (سقف ۳۰ دقیقه، مثل اندروید). فایل‌های موتور از بستهٔ رسمی
`sherpa_onnx_web` نسخهٔ ۲٫۰٫۴ (مجوز Apache-2.0، بدون مدل) می‌آیند؛
[`scripts/fetch-sherpa-wasm.mjs`](../scripts/fetch-sherpa-wasm.mjs) آن را یک بار دانلود می‌کند، با
SHA-256 ثابت بررسی می‌کند و در `public/sherpa-onnx/` می‌گذارد، و `npm start` و `npm run build` آن را
خودکار اجرا می‌کنند. Service Worker موتور را از پیش ذخیره می‌کند، پس بازشناسی بدون اینترنت هم کار
می‌کند. برنامهٔ اندروید این فایل‌ها را در خود ندارد و همچنان موتور بومی را به کار می‌برد.

## وب‌سایت (GitHub Pages)

وب‌سایت https://ava.1irani.com دومین برنامهٔ Angular در همین workspace است: `projects/site`. این
وب‌سایت به HTML ایستا پیش‌رندر می‌شود: فارسی در `/`، انگلیسی در `/en/` و آلمانی در `/de/`، هر کدام با
صفحه‌های راهنما، «چگونه کار می‌کند»، دانلود و درباره. رنگ‌ها و قلم با برنامه مشترک است
(`src/brand.css`) و همهٔ متن‌ها در `projects/site/src/app/content/` هستند (یک فایل برای هر زبان؛ نوع
داده تضمین می‌کند که هیچ زبانی فیلدی کم نداشته باشد).

- `npm run build:pages` وب‌سایت را می‌سازد، برنامه را با base href برابر `/app/` (پیکربندی `pages`)
  می‌سازد و هر دو را با `CNAME`، `.nojekyll` و `404.html` در `dist/pages` کنار هم می‌گذارد.
- گردش‌کار `.github/workflows/pages.yml` این کار را با هر push به `main` انجام می‌دهد و روی GitHub
  Pages منتشر می‌کند. در _Settings → Pages_ منبع باید _GitHub Actions_ باشد؛ دامنهٔ اختصاصی
  `ava.1irani.com` است (DNS: رکورد CNAME به `www1saeed.github.io`) همراه با _Enforce HTTPS_.
- Service Worker برنامه فقط `/app/` را پوشش می‌دهد و هرگز صفحه‌های وب‌سایت را نگه نمی‌دارد.
- وب‌سایت هم چیزی از سرورهای بیگانه بار نمی‌کند و آمارگیری ندارد.

## تضمین آفلاین بودن

- هیچ درخواستی هنگام اجرا به بیرون فرستاده نمی‌شود؛ قلم و همهٔ منابع درون برنامه‌اند.
- `index.html` یک Content Security Policy با `default-src 'self'` دارد؛ `connect-src` فقط خود برنامه،
  `blob:` (فایل‌های صوتی انتخاب‌شده) و Hugging Face (`huggingface.co` و میزبان‌های دانلودش) را برای
  دانلود مدل مجاز می‌کند، و `worker-src 'self'` برای Worker بازشناسی. اگر سرور سربرگ CSP خودش را
  بفرستد، باید در `script-src` مقدار `'wasm-unsafe-eval'` را هم مجاز کند، وگرنه موتور راه نمی‌افتد.
- تنها استفاده از شبکه، دانلود یک‌بارهٔ مدل است (در افزونهٔ بومی یا مرورگر، فقط https)، که وارد کردن
  از پوشه کاملاً جایگزین آن می‌شود.

## افزونهٔ `capacitor-offline-asr`

رابط برنامه‌نویسی در [`definitions.ts`](../plugins/capacitor-offline-asr/src/definitions.ts):
`getModelInfo`، `downloadModel` (با رویداد `downloadProgress`)، `importModel`، `deleteModel`،
`loadModel`، `startRecording`، `stopRecording`، `transcribe`، `pickAudioFile`. جزئیات فایل‌های
اندروید در [نسخهٔ انگلیسی](../README.md#plugin-capacitor-offline-asr) آمده است.

فایل‌های صوتی: دکمهٔ «فایل» پنجرهٔ انتخاب فایل را باز می‌کند (بدون نیاز به مجوز حافظه). هر قالبی که
MediaCodec بشناسد، تا ۳۰ دقیقه، پشتیبانی می‌شود.

محدودیت‌های شناخته‌شده: صدا در تکه‌های ثابت ۲۸ ثانیه‌ای پردازش می‌شود و ممکن است واژه‌ای در مرز دو
تکه بریده شود (موتور مرورگر از همین حالا در آرام‌ترین نقطه می‌بُرد). در مرورگر، انتخاب فایل یک نشانی
`blob:` می‌دهد که موتور WebAssembly مستقیم آن را می‌خواند.

## مجوز

MIT. یکسان‌سازی متن از [`@1irani/negar`](https://github.com/www1saeed/negar) می‌آید (MIT).

</div>
