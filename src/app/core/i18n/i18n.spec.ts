import { TestBed } from '@angular/core/testing';
import { memoryStore } from '../../infrastructure/platform/key-value-store';
import { SPEECH_ERROR_CODES } from '../domain';
import { APP_LANGUAGES, I18N_PREFS, I18n, MESSAGES, preferredLanguage, websiteUrl } from './i18n';

/** Every leaf of a dictionary as path → kind, so the languages can be compared. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return [`${path}:string`];
  if (typeof value === 'function') return [`${path}:fn${value.length}`];
  if (Array.isArray(value)) return [`${path}:array${value.length}`];
  return Object.entries(value as object).flatMap(([k, v]) => shape(v, `${path}.${k}`));
}

describe('dictionaries', () => {
  it('give every language every text', () => {
    for (const lang of APP_LANGUAGES) expect(shape(MESSAGES[lang])).toEqual(shape(MESSAGES.fa));
  });

  it('have no empty texts', () => {
    const empty = (v: unknown): boolean =>
      typeof v === 'string'
        ? v.trim() === ''
        : typeof v === 'object' && v !== null && Object.values(v).some(empty);
    for (const lang of APP_LANGUAGES) expect(empty(MESSAGES[lang])).toBe(false);
  });
});

describe('preferredLanguage', () => {
  it('takes the first supported language of the browser', () => {
    expect(preferredLanguage(['fr-FR', 'de-AT', 'en'])).toBe('de');
    expect(preferredLanguage(['en-US'])).toBe('en');
    expect(preferredLanguage(['fa-IR'])).toBe('fa');
  });

  it('falls back to Persian', () => {
    expect(preferredLanguage(['fr', 'tr'])).toBe('fa');
    expect(preferredLanguage([])).toBe('fa');
  });
});

describe('websiteUrl', () => {
  it('points to the website in the same language', () => {
    expect(websiteUrl('fa')).toBe('https://ava.1irani.com/');
    expect(websiteUrl('en', 'guide')).toBe('https://ava.1irani.com/en/guide');
    expect(websiteUrl('de', 'download')).toBe('https://ava.1irani.com/de/download');
  });
});

describe('I18n', () => {
  function create(saved: Record<string, string> = {}) {
    const prefs = memoryStore(saved);
    TestBed.configureTestingModule({ providers: [{ provide: I18N_PREFS, useValue: prefs }] });
    return { i18n: TestBed.inject(I18n), prefs };
  }

  it('uses the saved language and sets lang, dir and title of the page', async () => {
    const { i18n } = create({ 'app.language': 'de' });
    await i18n.ready;
    TestBed.tick();
    expect(i18n.lang()).toBe('de');
    expect(document.documentElement.lang).toBe('de');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.title).toBe('AVA Negar');
  });

  it('switches without a reload and remembers the choice', async () => {
    const { i18n, prefs } = create();
    await i18n.ready;
    i18n.setLanguage('fa');
    TestBed.tick();
    expect(document.documentElement.dir).toBe('rtl');
    expect(i18n.t().actions.copy).toBe('کپی');
    i18n.setLanguage('en');
    TestBed.tick();
    expect(i18n.t().actions.copy).toBe('Copy');
    expect(document.documentElement.dir).toBe('ltr');
    expect(await prefs.get('app.language')).toBe('en');
  });

  it('ignores an unknown saved value', async () => {
    const { i18n } = create({ 'app.language': 'xx' });
    const before = i18n.lang();
    await i18n.ready;
    expect(i18n.lang()).toBe(before);
  });

  it('formats numbers in the digits of the language', async () => {
    const { i18n } = create();
    i18n.setLanguage('fa');
    expect(i18n.number(12.5)).toBe('۱۲٫۵');
    i18n.setLanguage('de');
    expect(i18n.number(12.5)).toBe('12,5');
  });

  it('turns model error codes into texts of the interface language', async () => {
    const { i18n } = create();
    i18n.setLanguage('fa');
    expect(i18n.errorText('CHECKSUM_MISMATCH: model.onnx')).toContain('SHA-256');
    expect(i18n.errorText('MISSING_FILES: a.onnx, b.txt')).toContain('a.onnx, b.txt');
    expect(i18n.errorText('NO_SPACE: 132 MB')).toContain('۱۳۲ مگابایت');
    i18n.setLanguage('en');
    expect(i18n.errorText('NO_SPACE: 132 MB')).toBe(
      'Not enough space for the model (132 MB needed).',
    );
    expect(i18n.errorText('DOWNLOAD_FAILED: 404')).toContain('download failed');
    expect(i18n.errorText('boom')).toBe('boom');
  });

  it('has a text for every speech error in every language', () => {
    const { i18n } = create();
    for (const lang of ['fa', 'en', 'de'] as const) {
      i18n.setLanguage(lang);
      for (const code of SPEECH_ERROR_CODES) {
        expect(i18n.errorText(`${code}: detail`)).not.toMatch(/[A-Z]_|detail/);
      }
    }
    const tooLong = 'AUDIO_TOO_LONG: Audio is 75 min long; the limit is 60 min';
    expect(i18n.errorText(tooLong)).toContain('Grenze: 60 Minuten');
    expect(i18n.errorText('AUDIO_TOO_LONG')).not.toContain('null');
  });
});

describe('file names in messages', () => {
  it('are wrapped in Unicode isolates, so mixed directions keep their order', () => {
    for (const lang of APP_LANGUAGES) {
      expect(MESSAGES[lang].editor.transcribingFile('یادداشت-۱۲.m4a')).toContain(
        '⁨یادداشت-۱۲.m4a⁩',
      );
    }
  });
});
