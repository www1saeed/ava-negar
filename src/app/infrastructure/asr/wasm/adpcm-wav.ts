/**
 * Decoder for ADPCM-compressed WAV files (IMA/DVI ADPCM, format 0x11, and Microsoft ADPCM,
 * format 0x02). Old dictaphones and Windows recorders wrote them, and neither the browsers'
 * decodeAudioData nor Android's MediaCodec can read them. Plain PCM WAV still goes to the
 * platform decoder.
 */

export const WAVE_FORMAT_MS_ADPCM = 0x0002;
export const WAVE_FORMAT_IMA_ADPCM = 0x0011;

export interface AdpcmWavInfo {
  readonly format: typeof WAVE_FORMAT_MS_ADPCM | typeof WAVE_FORMAT_IMA_ADPCM;
  readonly channels: number;
  readonly sampleRate: number;
  readonly blockAlign: number;
  readonly samplesPerBlock: number;
  /** Microsoft ADPCM: the predictor coefficient pairs. */
  readonly coefficients: readonly (readonly [number, number])[];
  /** Number of samples per channel from the fact chunk, if there is one. */
  readonly totalSamples: number | null;
  readonly dataOffset: number;
  readonly dataLength: number;
}

export interface DecodedAudio {
  readonly sampleRate: number;
  /** One array per channel, samples in [-1, 1]. */
  readonly channels: Float32Array<ArrayBuffer>[];
}

const IMA_STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73,
  80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494,
  544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499,
  2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487,
  12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];
const IMA_INDEX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
const MS_ADAPT = [230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230];
/** The seven standard Microsoft ADPCM coefficient pairs. */
export const MS_STANDARD_COEFFICIENTS: readonly (readonly [number, number])[] = [
  [256, 0],
  [512, -256],
  [0, 0],
  [192, 64],
  [240, 0],
  [460, -208],
  [392, -232],
];

const clamp16 = (v: number) => (v > 32767 ? 32767 : v < -32768 ? -32768 : v);

/** Reads the header of an ADPCM WAV file; null for anything else (plain PCM, MP3, …). */
export function adpcmWavInfo(bytes: ArrayBuffer): AdpcmWavInfo | null {
  if (bytes.byteLength < 12) return null;
  const view = new DataView(bytes);
  const tag = (at: number) => String.fromCharCode(...new Uint8Array(bytes, at, 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let fmt: Omit<AdpcmWavInfo, 'totalSamples' | 'dataOffset' | 'dataLength'> | null = null;
  let totalSamples: number | null = null;
  for (let at = 12; at + 8 <= bytes.byteLength;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ' && size >= 16) {
      // Every field read below lies inside the declared chunk and inside the file.
      const end = Math.min(body + size, bytes.byteLength);
      if (body + 16 > end) return null;
      const fits = (at: number, length: number) => body + at + length <= end;
      const format = view.getUint16(body, true);
      if (format !== WAVE_FORMAT_IMA_ADPCM && format !== WAVE_FORMAT_MS_ADPCM) return null;
      const channels = view.getUint16(body + 2, true);
      const sampleRate = view.getUint32(body + 4, true);
      const blockAlign = view.getUint16(body + 12, true);
      const extra = fits(16, 2) ? view.getUint16(body + 16, true) : 0;
      let coefficients = MS_STANDARD_COEFFICIENTS;
      if (format === WAVE_FORMAT_MS_ADPCM && extra >= 4 && fits(20, 2)) {
        const count = view.getUint16(body + 20, true);
        if (count > 0 && 4 + count * 4 <= extra && fits(22, count * 4)) {
          coefficients = Array.from(
            { length: count },
            (_, i) =>
              [
                view.getInt16(body + 22 + i * 4, true),
                view.getInt16(body + 24 + i * 4, true),
              ] as const,
          );
        }
      }
      const header = format === WAVE_FORMAT_IMA_ADPCM ? 4 : 7;
      if (channels < 1 || channels > 8 || !sampleRate || blockAlign <= header * channels) {
        throw new Error('Damaged ADPCM WAV header');
      }
      // The block size decides: the samples per block follow from it, whatever the header says
      // (the fact chunk trims the padding of the last block).
      const samplesPerBlock =
        format === WAVE_FORMAT_IMA_ADPCM
          ? Math.floor(((blockAlign - 4 * channels) * 8) / (4 * channels)) + 1
          : Math.floor(((blockAlign - 7 * channels) * 2) / channels) + 2;
      fmt = { format, channels, sampleRate, blockAlign, samplesPerBlock, coefficients };
    } else if (id === 'fact' && size >= 4) {
      totalSamples = view.getUint32(body, true);
    } else if (id === 'data') {
      if (!fmt) return null;
      // A truncated file still decodes up to its end.
      const dataLength = Math.min(size, bytes.byteLength - body);
      return { ...fmt, totalSamples, dataOffset: body, dataLength };
    }
    at = body + size + (size & 1);
  }
  return null;
}

/** Decodes an ADPCM WAV file into float samples per channel; null if it is not one. */
export function decodeAdpcmWav(bytes: ArrayBuffer): DecodedAudio | null {
  const info = adpcmWavInfo(bytes);
  if (!info) return null;
  const blocks = Math.ceil(info.dataLength / info.blockAlign);
  let frames = blocks * info.samplesPerBlock;
  if (info.totalSamples !== null && info.totalSamples < frames) frames = info.totalSamples;
  const channels = Array.from({ length: info.channels }, () => new Float32Array(frames));
  const data = new Uint8Array(bytes, info.dataOffset, info.dataLength);
  const decodeBlock = info.format === WAVE_FORMAT_IMA_ADPCM ? imaBlock : msBlock;
  let written = 0;
  for (let b = 0; b < blocks && written < frames; b++) {
    const start = b * info.blockAlign;
    const block = data.subarray(start, Math.min(start + info.blockAlign, data.length));
    written += decodeBlock(block, info, channels, written, frames);
  }
  // A short last block leaves silence at the end: drop it.
  return {
    sampleRate: info.sampleRate,
    channels: written < frames ? channels.map((c) => c.subarray(0, written)) : channels,
  };
}

/** IMA ADPCM: per channel a 4-byte header, then groups of 4 bytes (8 samples) per channel. */
function imaBlock(
  block: Uint8Array,
  info: AdpcmWavInfo,
  out: Float32Array[],
  offset: number,
  frames: number,
): number {
  const ch = info.channels;
  if (block.length < 4 * ch) return 0;
  const predictor: number[] = [];
  const index: number[] = [];
  for (let c = 0; c < ch; c++) {
    predictor[c] = ((block[c * 4] | (block[c * 4 + 1] << 8)) << 16) >> 16;
    index[c] = Math.min(88, block[c * 4 + 2]);
    out[c][offset] = predictor[c] / 32768;
  }
  const groups = Math.floor((block.length - 4 * ch) / (4 * ch));
  for (let g = 0; g < groups; g++) {
    for (let c = 0; c < ch; c++) {
      const base = 4 * ch + (g * ch + c) * 4;
      for (let k = 0; k < 8; k++) {
        const pos = offset + 1 + g * 8 + k;
        const byte = block[base + (k >> 1)];
        const nibble = k & 1 ? byte >> 4 : byte & 0x0f;
        const step = IMA_STEPS[index[c]];
        let diff = step >> 3;
        if (nibble & 1) diff += step >> 2;
        if (nibble & 2) diff += step >> 1;
        if (nibble & 4) diff += step;
        predictor[c] = clamp16(nibble & 8 ? predictor[c] - diff : predictor[c] + diff);
        index[c] = Math.max(0, Math.min(88, index[c] + IMA_INDEX[nibble]));
        if (pos < frames && 1 + g * 8 + k < info.samplesPerBlock)
          out[c][pos] = predictor[c] / 32768;
      }
    }
  }
  return Math.min(1 + groups * 8, info.samplesPerBlock, frames - offset);
}

/** Microsoft ADPCM: predictor, delta and two samples per channel, then interleaved nibbles. */
function msBlock(
  block: Uint8Array,
  info: AdpcmWavInfo,
  out: Float32Array[],
  offset: number,
  frames: number,
): number {
  const ch = info.channels;
  if (block.length < 7 * ch) return 0;
  const int16 = (at: number) => ((block[at] | (block[at + 1] << 8)) << 16) >> 16;
  const coef1: number[] = [];
  const coef2: number[] = [];
  const delta: number[] = [];
  const s1: number[] = [];
  const s2: number[] = [];
  for (let c = 0; c < ch; c++) {
    const pair = info.coefficients[Math.min(block[c], info.coefficients.length - 1)];
    coef1[c] = pair[0];
    coef2[c] = pair[1];
    delta[c] = int16(ch + 2 * c);
    s1[c] = int16(3 * ch + 2 * c);
    s2[c] = int16(5 * ch + 2 * c);
  }
  const put = (c: number, i: number, v: number) => {
    if (offset + i < frames) out[c][offset + i] = v / 32768;
  };
  for (let c = 0; c < ch; c++) {
    put(c, 0, s2[c]);
    put(c, 1, s1[c]);
  }
  const nibbles = Math.min((block.length - 7 * ch) * 2, (info.samplesPerBlock - 2) * ch);
  for (let n = 0; n < nibbles; n++) {
    const byte = block[7 * ch + (n >> 1)];
    const code = n & 1 ? byte & 0x0f : byte >> 4;
    const c = n % ch;
    const predicted = (s1[c] * coef1[c] + s2[c] * coef2[c]) >> 8;
    const sample = clamp16(predicted + (code >= 8 ? code - 16 : code) * delta[c]);
    s2[c] = s1[c];
    s1[c] = sample;
    delta[c] = Math.max(16, (MS_ADAPT[code] * delta[c]) >> 8);
    put(c, 2 + Math.floor(n / ch), sample);
  }
  return Math.min(2 + Math.floor(nibbles / ch), frames - offset);
}

/** Linear resampling, enough for speech recognition (the native engine does the same). */
export function resampleLinear(
  input: Float32Array<ArrayBuffer>,
  from: number,
  to: number,
): Float32Array<ArrayBuffer> {
  if (from === to || input.length === 0) return input;
  const length = Math.floor(((input.length - 1) * to) / from) + 1;
  const out = new Float32Array(length);
  const step = from / to;
  for (let i = 0; i < length; i++) {
    const x = i * step;
    const i0 = Math.floor(x);
    const s0 = input[i0];
    const s1 = input[Math.min(i0 + 1, input.length - 1)];
    out[i] = s0 + (s1 - s0) * (x - i0);
  }
  return out;
}
