import { InjectionToken } from '@angular/core';
import { IS_PLAY_BUILD } from '../distribution';
import type {
  AudioFilePicker,
  Punctuator,
  SpeechModelManager,
  SpeechToTextEngine,
  TextNormalizer,
  UpdateChecker,
  WordSuggester,
} from '../domain';

export const SPEECH_TO_TEXT_ENGINE = new InjectionToken<SpeechToTextEngine>(
  'SPEECH_TO_TEXT_ENGINE',
);
export const TEXT_NORMALIZER = new InjectionToken<TextNormalizer>('TEXT_NORMALIZER');
export const PUNCTUATOR = new InjectionToken<Punctuator>('PUNCTUATOR');
export const WORD_SUGGESTER = new InjectionToken<WordSuggester>('WORD_SUGGESTER');
export const AUDIO_FILE_PICKER = new InjectionToken<AudioFilePicker>('AUDIO_FILE_PICKER');
export const SPEECH_MODEL_MANAGER = new InjectionToken<SpeechModelManager>('SPEECH_MODEL_MANAGER');
/** The build for Google Play, which leaves updates to Google Play. */
export const PLAY_BUILD = new InjectionToken<boolean>('PLAY_BUILD', {
  providedIn: 'root',
  factory: () => IS_PLAY_BUILD,
});
export const UPDATE_CHECKER = new InjectionToken<UpdateChecker>('UPDATE_CHECKER');
