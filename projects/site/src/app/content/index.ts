import { DE } from './de';
import { EN } from './en';
import { FA } from './fa';
import type { Lang, SiteContent } from './types';

export * from './types';

export const CONTENT: Readonly<Record<Lang, SiteContent>> = { fa: FA, en: EN, de: DE };
