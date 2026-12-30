import { SPEECH_ERROR_CODES } from '../domain';
import {
  computed,
  DOCUMENT,
  effect,
  inject,
  Injectable,
  InjectionToken,
  signal,
} from '@angular/core';
import {
  capacitorPreferences,
  type KeyValueStore,
} from '../../infrastructure/platform/key-value-store';
import { DE } from './de';
import { EN } from './en';
import { FA, type Messages } from './fa';

export type AppLanguage = 'fa' | 'en' | 'de';
export const APP_LANGUAGES: readonly AppLanguage[] = ['fa', 'en', 'de'];
export const MESSAGES: Readonly<Record<AppLanguage, Messages>> = { fa: FA, en: EN, de: DE };
export const LANGUAGE_NAMES: Readonly<Record<AppLanguage, string>> = {
  fa: 'فارسی',
  en: 'English',
  de: 'Deutsch',
};

const LOCALES: Readonly<Record<AppLanguage, string>> = { fa: 'fa-IR', en: 'en', de: 'de' };
const PREF_KEY = 'app.language';

export const LINKS = {
  developer: 'https://1saeed.com/',
  negar: 'https://negar.1irani.com/',
  repo: 'https://github.com/www1saeed/ava-negar',
  issues: 'https://github.com/www1saeed/ava-negar/issues',
} as const;

/** A page of the website in the given language: Persian at the root, /en/ and /de/ otherwise. */
export function websiteUrl(
  lang: AppLanguage,
  page: '' | 'guide' | 'how' | 'download' | 'about' | 'privacy' = '',
) {
  return `https://ava.1irani.com/${lang === 'fa' ? '' : `${lang}/`}${page}`;
}

export const I18N_PREFS = new InjectionToken<KeyValueStore>('I18N_PREFS', {
  providedIn: 'root',
  factory: () => capacitorPreferences,
});

/** The first supported language in the browser's or system's preference list; Persian otherwise. */
export function preferredLanguage(languages: readonly string[]): AppLanguage {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    if ((APP_LANGUAGES as readonly string[]).includes(base)) return base as AppLanguage;
  }
  return 'fa';
}

/**
 * Interface language at runtime: texts, number format, lang and dir of the page. The saved choice
 * wins over the browser language; switching needs no reload.
 */
@Injectable({ providedIn: 'root' })
export class I18n {
  private readonly prefs = inject(I18N_PREFS);
  private readonly document = inject(DOCUMENT);

  readonly lang = signal<AppLanguage>(
    preferredLanguage(typeof navigator === 'undefined' ? [] : (navigator.languages ?? [])),
  );
  readonly t = computed(() => MESSAGES[this.lang()]);
  readonly dir = computed(() => (this.lang() === 'fa' ? 'rtl' : 'ltr'));
  private readonly numbers = computed(
    () => new Intl.NumberFormat(LOCALES[this.lang()], { maximumFractionDigits: 1 }),
  );

  readonly ready: Promise<void> = this.load();

  constructor() {
    effect(() => {
      const html = this.document.documentElement;
      html.lang = this.lang();
      html.dir = this.dir();
      this.document.title = this.t().appName;
    });
  }

  setLanguage(lang: AppLanguage) {
    this.lang.set(lang);
    void this.prefs.set(PREF_KEY, lang);
  }

  /** A number in the digits of the interface language (۱۲٫۵, 12.5, 12,5). */
  number(value: number): string {
    return this.numbers().format(value);
  }

  /** The model and speech error codes in the interface language; other messages are shown as they are. */
  errorText(message: string): string {
    const e = this.t().errors;
    const after = (code: string) => message.slice(code.length).replace(/^:\s*/, '');
    if (message.startsWith('MISSING_FILES')) return e.missingFiles(after('MISSING_FILES'));
    if (message.startsWith('CHECKSUM_MISMATCH')) return e.checksum;
    if (message.startsWith('NO_SPACE')) {
      const mb = Number(after('NO_SPACE').replace(/\s*MB$/, ''));
      return e.noSpace(Number.isFinite(mb) ? this.number(mb) : after('NO_SPACE'));
    }
    if (message.startsWith('DOWNLOAD_FAILED')) return e.downloadFailed;
    if (message.startsWith('OPFS_UNSUPPORTED')) return e.opfsUnsupported;
    const speech = SPEECH_ERROR_CODES.find((code) => message.split(':', 1)[0] === code);
    switch (speech) {
      case 'MIC_DENIED':
        return e.micDenied;
      case 'MIC_UNAVAILABLE':
        return e.micUnavailable;
      case 'RECORDING_FAILED':
        return e.recordingFailed;
      case 'RECORDING_CUT':
        return e.recordingCut;
      case 'AUDIO_UNSUPPORTED':
        return e.audioUnsupported;
      case 'AUDIO_TOO_LONG': {
        const limit = /limit is (\d+) min/.exec(message);
        return e.audioTooLong(limit ? this.number(Number(limit[1])) : null);
      }
      case 'AUDIO_MISSING':
        return e.audioMissing;
      case 'PICK_FAILED':
        return e.pickFailed;
      case 'NO_SPEECH':
        return e.noSpeech;
      case 'MODEL_MISSING':
        return e.modelMissing;
      case 'MODEL_LOAD_FAILED':
        return e.modelLoadFailed;
      case 'OUT_OF_MEMORY':
        return e.outOfMemory;
      case 'TRANSCRIBE_FAILED':
        return e.transcribeFailed;
      default:
        return message;
    }
  }

  private async load() {
    const saved = await this.prefs.get(PREF_KEY);
    if (saved && (APP_LANGUAGES as readonly string[]).includes(saved)) {
      this.lang.set(saved as AppLanguage);
    }
  }
}
