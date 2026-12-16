import type { NegarOptions, TextNormalizer } from '../../core/domain';
import { DEFAULT_NEGAR_OPTIONS } from '../../core/domain';
import { cleanZwnj, normalizeChars, toPersianDigits } from './vendor/orthography';
import { fixPunctuation, fixSpacing, insertHalfSpaces } from './virastar-rules';

/**
 * TextNormalizer backed by Negar's orthography plus the Virastar rules.
 * Synchronous, no I/O, no network: safe to call on every keystroke.
 */
export class NegarNormalizerAdapter implements TextNormalizer {
  normalize(text: string, options: NegarOptions = {}): string {
    const o = { ...DEFAULT_NEGAR_OPTIONS, ...options };
    let s = text;
    if (o.fixCharacters) s = normalizeChars(s);
    if (o.fixSpacing) s = fixSpacing(s);
    if (o.fixDigits) s = toPersianDigits(s);
    if (o.fixHalfSpaces) s = insertHalfSpaces(s);
    if (o.fixPunctuation) s = fixPunctuation(s);
    // Always last: removes ZWNJ that ended up after non-joining letters or at word edges.
    if (o.fixHalfSpaces || o.fixCharacters) s = cleanZwnj(s);
    return s;
  }
}
