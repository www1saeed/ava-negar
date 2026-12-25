import { insideNumber } from './number-words';
import type { ModelProgressCallback } from './speech-model-manager';

/** Port: puts ، . ؟ into recognized text, with a model that is downloaded once. */
export interface Punctuator {
  /** Download size in bytes. */
  readonly sizeBytes: number;
  /** False where the device cannot run it. */
  readonly supported: boolean;
  installed(): Promise<boolean>;
  /** Downloads the model once; aborting `signal` rejects with a `DownloadCancelledError`. */
  download(onProgress?: ModelProgressCallback, signal?: AbortSignal): Promise<void>;
  remove(): Promise<void>;
  /** Gives up what is running and frees the memory. */
  stop(): void;
  /** The text with marks after its words; everything else in it stays as it is. */
  punctuate(text: string): Promise<string>;
}

export type Mark = '' | '.' | '،' | '؟';

const HAS_MARKS = /[.,،؛;:؟?!…](?=\s|$)/u;

/** Whisper writes marks itself: such a text is left alone. */
export const hasMarks = (text: string): boolean => HAS_MARKS.test(text);

/**
 * Puts one mark after each word (`marks` in the order of the words). Spaces and lines stay. A line
 * ends where the speaker paused for long, so a sentence ends there too. Number words stay together:
 * a wrong mark between them would make two numbers of one.
 */
export function addMarks(text: string, marks: readonly Mark[]): string {
  const words = text.match(/\S+/gu) ?? [];
  let i = 0;
  return text.replace(/\S+(?=(\n?))/gu, (word, newLine: string) => {
    const mark = marks[i++] ?? '';
    if (newLine) return word + (mark === '؟' ? mark : '.');
    return i < words.length && insideNumber(word, words[i]) ? word : word + mark;
  });
}
