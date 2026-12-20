import type { AsrModelFile, AsrModelSpec } from 'capacitor-offline-asr';

/**
 * Boost per hotword token. On a test recording, 3.5 to 5 recognized most listed terms without
 * inserting them where they were not said; 7 inserted them (docs/shenava-transducer-validation.md).
 */
export const HOTWORDS_SCORE = 4;
/** More terms make decoding slower and false insertions likelier. */
export const MAX_HOTWORDS = 200;
const MAX_LENGTH = 60;

/**
 * Files a model works without: the BPE vocabulary only serves hotwords. A model installed before
 * it was added stays installed; the file is fetched when the user first saves hotwords.
 */
export function isOptionalFile(file: AsrModelFile): boolean {
  return file.role === 'bpeVocab';
}

/** Only transducer models with their own BPE vocabulary can use hotwords. */
export function supportsHotwords(spec: AsrModelSpec): boolean {
  return spec.type === 'nemo_transducer' && spec.files.some((f) => f.role === 'bpeVocab');
}

/**
 * One term or phrase per line, in the spelling the recognizer writes: Arabic ي/ك become ی/ک,
 * vowel marks are removed, and anything else that is not a Persian letter becomes a space. That
 * includes ZWNJ, which the model never writes and which makes the encoder drop the line.
 * Empty, repeated and overlong lines are dropped.
 */
export function normalizeHotwords(text: string): string[] {
  const seen = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const term = line
      .normalize('NFKC')
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u064b-\u065f\u0670]/g, '')
      // Only Persian/Arabic letters: digits, Latin and punctuation are not in the model's
      // vocabulary, and `:` or `/` have a meaning in the hotwords file.
      .replace(/[^\u0621-\u064a\u066e-\u06d3\u06d5\u06fa-\u06ff]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (term && term.length <= MAX_LENGTH) seen.add(term);
    if (seen.size === MAX_HOTWORDS) break;
  }
  return [...seen];
}
