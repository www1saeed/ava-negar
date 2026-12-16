import { InjectionToken } from '@angular/core';
import type { SpeechToTextEngine, TextNormalizer } from '../domain';

export const SPEECH_TO_TEXT_ENGINE = new InjectionToken<SpeechToTextEngine>(
  'SPEECH_TO_TEXT_ENGINE',
);
export const TEXT_NORMALIZER = new InjectionToken<TextNormalizer>('TEXT_NORMALIZER');
