/**
 * Persian interface texts: the reference for every language. Functions take the values they
 * show, already formatted for the language (digits, units).
 */
export const FA = {
  appName: 'آوا نگار',
  tagline: 'تبدیل گفتار به نوشتار، بدون اینترنت',
  header: { models: 'مدل‌ها', info: 'درباره', settings: 'تنظیمات' },
  model: {
    checking: 'در حال بررسی مدل گفتار…',
    missing: 'مدل فارسی هنوز روی دستگاه نیست. فقط یک بار دانلود می‌شود.',
    importOffline: 'وارد کردن بدون اینترنت',
    download: 'دانلود مدل',
    downloading: 'در حال دانلود مدل…',
    downloadProgress: 'پیشرفت دانلود مدل',
    ready: 'مدل فارسی آماده است ✓',
    unavailable: 'مدل در دسترس نیست.',
    retry: 'تلاش دوباره',
  },
  editor: {
    label: 'متن',
    placeholder: 'برای شروع، دکمهٔ میکروفون را بزنید و صحبت کنید…',
    negar: 'ویرایش خودکار با نگار',
    openKeyboard: 'صفحه‌کلید فارسی',
    characterBar: 'نوار نیم‌فاصله و نشانه‌ها',
    compare: 'مقایسهٔ متن خام و ویرایش‌شده',
    comparison: 'مقایسه',
    raw: 'خروجی خام',
    edited: 'پس از ویرایش نگار',
    // \u2068…\u2069 isolate the name, so a name in the other direction keeps its order.
    transcribingFile: (name: string) => `در حال تبدیل فایل «\u2068${name}\u2069» روی دستگاه…`,
  },
  actions: {
    copy: 'کپی',
    share: 'اشتراک',
    transcribeFile: 'تبدیل فایل صوتی',
    clear: 'پاک کردن',
    startRecording: 'شروع ضبط',
    stopRecording: 'توقف ضبط',
    copied: 'کپی شد',
    shareUnavailable: 'اشتراک‌گذاری در دسترس نیست؛ متن کپی شد',
    undo: 'برگرداندن',
    cleared: 'متن پاک شد',
  },
  status: {
    idle: 'آماده',
    recording: 'در حال ضبط…',
    transcribing: 'در حال تبدیل روی دستگاه…',
  },
  settings: {
    title: 'مدل‌های گفتار',
    close: 'بستن',
    intro:
      'مدل فعال برای ضبط و تبدیل فایل استفاده می‌شود. بدون اینترنت می‌توانید فایل‌های مدل را از یک پوشه روی دستگاه وارد کنید.',
    busy: 'تا پایان ضبط یا تبدیل نمی‌توان مدل را تغییر داد.',
    megabytes: (n: string) => `${n} مگابایت`,
    wer: (n: string) => `خطای واژه ${n}٪`,
    license: 'مجوز',
    nonCommercial: 'فقط برای استفادهٔ غیرتجاری',
    installed: 'روی دستگاه',
    notInstalled: 'نصب نشده',
    downloading: 'در حال دانلود…',
    importing: 'در حال وارد کردن…',
    progress: (name: string) => `پیشرفت ${name}`,
    delete: 'حذف',
    confirmDelete: 'حذف قطعی؟',
    download: 'دانلود',
    importFolder: 'وارد کردن از پوشه',
    guideLink: 'راهنما و دربارهٔ آوا نگار',
    negarLink: 'نگار: تبدیل پینگلیش به فارسی',
  },
  errors: {
    missingFiles: (files: string) => `پوشهٔ انتخاب‌شده همهٔ فایل‌های مدل را ندارد (${files}).`,
    checksum: 'فایل‌های مدل ناقص یا خراب‌اند (بررسی SHA-256 ناموفق بود).',
    noSpace: (mb: string) => `فضای کافی برای مدل نیست (${mb} مگابایت لازم است).`,
    downloadFailed: 'دانلود مدل ناموفق بود. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.',
    opfsUnsupported:
      'این مرورگر ذخیرهٔ مدل را پشتیبانی نمی‌کند. لطفاً از نسخهٔ تازهٔ Chrome، Edge یا Firefox استفاده کنید.',
  },
  keyboard: {
    label: 'صفحه‌کلید فارسی',
    physical: 'صفحه‌کلید رایانه هم فارسی بنویسد',
    close: 'بستن صفحه‌کلید',
    shift: 'شیفت',
    persianDigits: 'ارقام فارسی',
    latinDigits: 'ارقام لاتین',
    halfSpace: 'نیم‌فاصله',
    space: 'فاصله',
    newline: 'خط تازه',
    backspace: 'پاک کردن نویسهٔ پیشین',
    bar: 'نویسه‌های فارسی',
    convertDigits: 'تبدیل ارقام فارسی و لاتین در متن برگزیده',
    keys: {
      openQuote: 'گیومهٔ باز',
      closeQuote: 'گیومهٔ بسته',
      question: 'نشانهٔ پرسش',
      comma: 'ویرگول',
      semicolon: 'نقطه‌ویرگول',
      tatweel: 'کشیده',
      sukun: 'سکون',
      dammatan: 'تنوین ضم',
      kasratan: 'تنوین کسر',
      fathatan: 'تنوین فتح',
      damma: 'ضمه',
      kasra: 'کسره',
      fatha: 'فتحه',
      shadda: 'تشدید',
      madda: 'مد',
      superscriptAlef: 'الف کوچک',
      hamzaAbove: 'همزهٔ بالا',
    },
  },
  suggestions: {
    bar: (word: string) => `گزینه‌های «\u2068${word}\u2069»`,
    pick: (option: string) => `به جای آن «\u2068${option}\u2069»`,
    keep: 'همین بماند',
    keepLabel: (word: string) => `«\u2068${word}\u2069» همین‌طور بماند`,
    count: (n: number, shown: string) => (n === 1 ? 'یک واژهٔ نامطمئن' : `${shown} واژهٔ نامطمئن`),
    reasons: {
      unknown: 'در واژه‌نامه نیست',
      homophone: 'هم‌آوای واژه‌های دیگر',
      split: 'شاید دو واژه',
      merge: 'شاید یک واژه',
      colloquial: 'گفتاری',
      learned: 'آموخته',
      corrected: 'برنامه آن را تغییر داد',
    },
  },
  update: {
    available: 'نسخهٔ تازه‌ای از آوا نگار آماده است.',
    availableVersion: (v: string) => `آوا نگار \u2068${v}\u2069 در دسترس است.`,
    reload: 'بارگذاری دوباره',
    download: 'دانلود',
    later: 'فعلاً نه',
    broken:
      'فایل‌های ذخیره‌شدهٔ برنامه خراب شده‌اند. برای بارگیری دوباره، صفحه را از نو بارگذاری کنید.',
    carryFailed:
      'متن برای بارگذاری دوباره نگه داشته نشد. اول آن را کپی کنید، بعد دوباره بارگذاری کنید.',
    reloadAnyway: 'بارگذاری دوباره بدون متن',
  },
  prefs: {
    title: 'تنظیمات',
    close: 'بستن',
    text: 'متن',
    negar: 'ویرایش با نگار',
    negarHint: 'فاصله‌ها، نیم‌فاصله‌ها، نشانه‌گذاری و حروف عربی را در متن تازه درست می‌کند.',
    suggestions: 'پیشنهاد واژه',
    suggestionsHint:
      'متن تازه محتمل‌ترین املا را می‌گیرد؛ واژه‌های نامطمئن نشان‌دار می‌شوند و با لمس، گزینه‌ها را نشان می‌دهند. به نگار نیاز دارد.',
    input: 'ورودی',
    keyboard: 'نمایش صفحه‌کلید فارسی روی صفحه',
    characterBar: 'نوار نیم‌فاصله و نشانه‌ها بالای صفحه‌کلید',
    model: 'مدل گفتار',
    noModel: 'هنوز مدلی انتخاب نشده',
    manageModels: 'مدیریت مدل‌ها',
    app: 'برنامه',
    language: 'زبان برنامه',
    about: 'دربارهٔ آوا نگار',
    saved: 'تغییرها فوراً اعمال و روی همین دستگاه نگه داشته می‌شوند.',
    notSaved: 'انتخاب‌های شما روی این دستگاه ذخیره نشد؛ تا بسته شدن برنامه اعمال می‌شوند.',
    updates: 'بررسی به‌روزرسانی',
    updatesHintApp:
      'برنامه روزی یک بار از گیت‌هاب آخرین نسخه را می‌پرسد. هیچ داده‌ای فرستاده نمی‌شود؛ گیت‌هاب نشانی IP را می‌بیند.',
    updatesHintWeb: 'برنامهٔ وب فقط از وب‌سایت خودش نسخهٔ تازه را می‌پرسد.',
  },
  info: {
    title: 'دربارهٔ آوا نگار',
    close: 'بستن',
    version: (v: string) => `نسخهٔ ${v}`,
    about:
      'آوا نگار گفتار فارسی را روی همین دستگاه به متن تبدیل می‌کند و نگار آن را ویرایش می‌کند. صدای شما هرگز از دستگاه بیرون نمی‌رود؛ پس از یک بار دانلود مدل، برنامه بدون اینترنت کار می‌کند.',
    website: 'وب‌سایت',
    guide: 'راهنما',
    how: 'چگونه کار می‌کند',
    download: 'دانلود',
    more: 'بیشتر',
    negar: 'نگار: تبدیل پینگلیش به فارسی',
    source: 'کد منبع',
    issues: 'گزارش اشکال و پیشنهاد',
    licenses: 'مجوزها',
    licenseList: [
      'sherpa-onnx: Apache-2.0',
      'مدل‌های شنوا: cc-by-nc-4.0 (غیرتجاری)',
      'Whisper: MIT',
      'قلم وزیرمتن: SIL Open Font License',
      'آیکون‌های Lucide: ISC',
    ],
    updates:
      'بررسی به‌روزرسانی هنگام باز کردن برنامه. اندروید: روزی یک بار از گیت‌هاب آخرین نسخه پرسیده می‌شود؛ هیچ داده‌ای فرستاده نمی‌شود و گیت‌هاب فقط نشانی IP را می‌بیند. در تنظیمات می‌توانید آن را خاموش کنید.',
  },
};

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => string
    ? (...args: A) => string
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : { readonly [K in keyof T]: Widen<T[K]> };

/** The shape every language fills completely. */
export type Messages = Widen<typeof FA>;
