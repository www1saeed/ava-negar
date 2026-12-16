/**
 * Port: Persian typographic clean-up (Virastar).
 *
 * Must be synchronous and work fully offline.
 */
export interface NegarOptions {
  /** Arabic glyphs → Persian (ي→ی, ك→ک, ة→ه, Arabic-Indic digits → Persian digits). */
  readonly fixCharacters?: boolean;
  /** Insert half-spaces (ZWNJ) for می/نمی, ها/های, ‌ام/‌ای, تر/ترین, … */
  readonly fixHalfSpaces?: boolean;
  /** Latin digits → Persian digits (۰–۹), including decimal and thousands separators. */
  readonly fixDigits?: boolean;
  /** Latin punctuation → Persian (، ؛ ؟ ٪) and spacing around punctuation. */
  readonly fixPunctuation?: boolean;
  /** Collapse repeated spaces and trim lines. */
  readonly fixSpacing?: boolean;
}

export const DEFAULT_NEGAR_OPTIONS: Required<NegarOptions> = {
  fixCharacters: true,
  fixHalfSpaces: true,
  fixDigits: true,
  fixPunctuation: true,
  fixSpacing: true,
};

export interface TextNormalizer {
  normalize(text: string, options?: NegarOptions): string;
}
