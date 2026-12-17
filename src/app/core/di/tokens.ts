import { InjectionToken } from '@angular/core';
import type {
  AudioFilePicker,
  SpeechModelManager,
  SpeechToTextEngine,
  TextNormalizer,
} from '../domain';

export const SPEECH_TO_TEXT_ENGINE = new InjectionToken<SpeechToTextEngine>(
  'SPEECH_TO_TEXT_ENGINE',
);
export const TEXT_NORMALIZER = new InjectionToken<TextNormalizer>('TEXT_NORMALIZER');
export const AUDIO_FILE_PICKER = new InjectionToken<AudioFilePicker>('AUDIO_FILE_PICKER');
export const SPEECH_MODEL_MANAGER = new InjectionToken<SpeechModelManager>('SPEECH_MODEL_MANAGER');
