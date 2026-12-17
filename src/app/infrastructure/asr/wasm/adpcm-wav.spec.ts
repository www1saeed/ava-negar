import {
  adpcmWavInfo,
  decodeAdpcmWav,
  MS_STANDARD_COEFFICIENTS,
  resampleLinear,
  WAVE_FORMAT_IMA_ADPCM,
  WAVE_FORMAT_MS_ADPCM,
} from './adpcm-wav';
import { decodeToPcm16k } from './pcm-audio';

// Reference encoders (the standard IMA and Microsoft ADPCM algorithms) to build test files.
const IMA_STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73,
  80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494,
  544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499,
  2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487,
  12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
];
const IMA_INDEX = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
const MS_ADAPT = [230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230];
const clamp16 = (v: number) => Math.max(-32768, Math.min(32767, v));

function sine(frames: number, rate: number, hz: number, phase = 0): Int16Array {
  return Int16Array.from({ length: frames }, (_, i) =>
    Math.round(12000 * Math.sin((2 * Math.PI * hz * i) / rate + phase)),
  );
}

// Like real encoders, both carry the step size from block to block (`carry`).
function imaEncodeBlock(
  channels: Int16Array[],
  start: number,
  perBlock: number,
  carry: number[],
  recon: number[][],
): number[] {
  const out: number[] = [];
  const state = channels.map((s, c) => ({ predictor: s[start] ?? 0, index: carry[c] ?? 0 }));
  state.forEach((st, c) => {
    out.push(st.predictor & 0xff, (st.predictor >> 8) & 0xff, st.index, 0);
    recon[c][start] = st.predictor;
  });
  for (let g = 0; g < (perBlock - 1) / 8; g++) {
    channels.forEach((samples, c) => {
      const st = state[c];
      const nibbles: number[] = [];
      for (let k = 0; k < 8; k++) {
        const x = samples[start + 1 + g * 8 + k] ?? 0;
        const step = IMA_STEPS[st.index];
        let diff = x - st.predictor;
        let code = 0;
        if (diff < 0) {
          code = 8;
          diff = -diff;
        }
        if (diff >= step) {
          code |= 4;
          diff -= step;
        }
        if (diff >= step >> 1) {
          code |= 2;
          diff -= step >> 1;
        }
        if (diff >= step >> 2) code |= 1;
        let d = step >> 3;
        if (code & 1) d += step >> 2;
        if (code & 2) d += step >> 1;
        if (code & 4) d += step;
        st.predictor = clamp16(code & 8 ? st.predictor - d : st.predictor + d);
        st.index = Math.max(0, Math.min(88, st.index + IMA_INDEX[code]));
        recon[c][start + 1 + g * 8 + k] = st.predictor;
        nibbles.push(code);
      }
      for (let k = 0; k < 8; k += 2) out.push(nibbles[k] | (nibbles[k + 1] << 4));
    });
  }
  state.forEach((st, c) => (carry[c] = st.index));
  return out;
}

function msEncodeBlock(
  channels: Int16Array[],
  start: number,
  perBlock: number,
  block: number,
  carry: number[],
  recon: number[][],
) {
  const ch = channels.length;
  const predictorIndex = block % 7; // Every coefficient pair gets used.
  const [c1, c2] = MS_STANDARD_COEFFICIENTS[predictorIndex];
  const st = channels.map((s, c) => ({
    s1: s[start + 1] ?? 0,
    s2: s[start] ?? 0,
    delta: carry[c] ?? 16,
  }));
  const header: number[] = [];
  const int16 = (v: number) => [v & 0xff, (v >> 8) & 0xff];
  st.forEach((s, c) => {
    recon[c][start] = s.s2;
    recon[c][start + 1] = s.s1;
  });
  for (let c = 0; c < ch; c++) header.push(predictorIndex);
  for (const s of st) header.push(...int16(s.delta));
  for (const s of st) header.push(...int16(s.s1));
  for (const s of st) header.push(...int16(s.s2));
  const codes: number[] = [];
  for (let i = 2; i < perBlock; i++) {
    channels.forEach((samples, c) => {
      const s = st[c];
      const predicted = (s.s1 * c1 + s.s2 * c2) >> 8;
      const code = Math.max(
        -8,
        Math.min(7, Math.round(((samples[start + i] ?? 0) - predicted) / s.delta)),
      );
      const sample = clamp16(predicted + code * s.delta);
      s.s2 = s.s1;
      s.s1 = sample;
      recon[c][start + i] = sample;
      s.delta = Math.max(16, (MS_ADAPT[code & 15] * s.delta) >> 8);
      codes.push(code & 15);
    });
  }
  for (let i = 0; i < codes.length; i += 2) header.push((codes[i] << 4) | (codes[i + 1] ?? 0));
  st.forEach((s, c) => (carry[c] = s.delta));
  return header;
}

/** The file, and what a correct decoder must return: the encoder's own reconstruction. */
function encode(format: number, channels: Int16Array[], rate: number, blockAlign: number) {
  const ch = channels.length;
  const frames = channels[0].length;
  const perBlock =
    format === WAVE_FORMAT_IMA_ADPCM
      ? ((blockAlign - 4 * ch) * 8) / (4 * ch) + 1
      : ((blockAlign - 7 * ch) * 2) / ch + 2;
  const data: number[] = [];
  const carry: number[] = [];
  const recon = channels.map(() => [] as number[]);
  for (let start = 0, b = 0; start < frames; start += perBlock, b++) {
    const block =
      format === WAVE_FORMAT_IMA_ADPCM
        ? imaEncodeBlock(channels, start, perBlock, carry, recon)
        : msEncodeBlock(channels, start, perBlock, b, carry, recon);
    data.push(...block, ...new Array(blockAlign - block.length).fill(0));
  }
  const extra = format === WAVE_FORMAT_MS_ADPCM ? 4 + 7 * 4 : 2;
  const fmtSize = 20 + extra - 2;
  const bytes = new Uint8Array(12 + 8 + fmtSize + 12 + 8 + data.length);
  const view = new DataView(bytes.buffer);
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => (bytes[at + i] = c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, fmtSize, true);
  view.setUint16(20, format, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, Math.round((rate * blockAlign) / perBlock), true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 4, true);
  view.setUint16(36, extra, true);
  view.setUint16(38, perBlock, true);
  let at = 40;
  if (format === WAVE_FORMAT_MS_ADPCM) {
    view.setUint16(at, 7, true);
    at += 2;
    for (const [a, b] of MS_STANDARD_COEFFICIENTS) {
      view.setInt16(at, a, true);
      view.setInt16(at + 2, b, true);
      at += 4;
    }
  }
  text(at, 'fact');
  view.setUint32(at + 4, 4, true);
  view.setUint32(at + 8, frames, true);
  text(at + 12, 'data');
  view.setUint32(at + 16, data.length, true);
  bytes.set(data, at + 20);
  const expected = recon.map((c) => Float32Array.from(c.slice(0, frames), (v) => v / 32768));
  return { bytes: bytes.buffer, expected };
}

function wav(format: number, channels: Int16Array[], rate: number, blockAlign: number) {
  return encode(format, channels, rate, blockAlign).bytes;
}

/** Root-mean-square difference between the decoded and the original audio, in [0, 1]. */
function error(decoded: Float32Array, original: Int16Array): number {
  let sum = 0;
  for (let i = 0; i < original.length; i++) sum += (decoded[i] - original[i] / 32768) ** 2;
  return Math.sqrt(sum / original.length);
}

describe('ADPCM WAV', () => {
  const rate = 8000;
  const left = sine(4000, rate, 440);
  const right = sine(4000, rate, 330, 1);

  for (const [name, format, blockAlign] of [
    ['IMA', WAVE_FORMAT_IMA_ADPCM, 256],
    ['Microsoft', WAVE_FORMAT_MS_ADPCM, 256],
  ] as const) {
    it(`decodes ${name} ADPCM mono close to the original`, () => {
      const { bytes, expected } = encode(format, [left], rate, blockAlign);
      const decoded = decodeAdpcmWav(bytes)!;
      expect(decoded.sampleRate).toBe(rate);
      // Exactly what the encoder reconstructed; the fact chunk trims the last block's padding.
      expect(decoded.channels).toEqual(expected);
      expect(error(decoded.channels[0], left)).toBeLessThan(0.03);
    });

    it(`decodes ${name} ADPCM stereo with the channels apart`, () => {
      const { bytes, expected } = encode(format, [left, right], rate, blockAlign * 2);
      expect(decodeAdpcmWav(bytes)!.channels).toEqual(expected);
    });
  }

  it('reads the header, and leaves other files to the platform', () => {
    const info = adpcmWavInfo(wav(WAVE_FORMAT_IMA_ADPCM, [left], rate, 256))!;
    expect(info).toMatchObject({ format: 0x11, channels: 1, sampleRate: 8000, blockAlign: 256 });
    expect(info.samplesPerBlock).toBe(505);
    expect(info.totalSamples).toBe(4000);

    const pcm = new Uint8Array(wav(WAVE_FORMAT_IMA_ADPCM, [left], rate, 256));
    new DataView(pcm.buffer).setUint16(20, 1, true); // Plain PCM
    expect(adpcmWavInfo(pcm.buffer)).toBeNull();
    expect(decodeAdpcmWav(new TextEncoder().encode('ID3 not a wav').buffer)).toBeNull();
  });

  it('follows the block size when the header understates the samples per block', () => {
    const { bytes, expected } = encode(WAVE_FORMAT_IMA_ADPCM, [left], rate, 256);
    new DataView(bytes).setUint16(38, 504, true); // 256 bytes hold 505 samples
    expect(adpcmWavInfo(bytes)!.samplesPerBlock).toBe(505);
    expect(decodeAdpcmWav(bytes)!.channels).toEqual(expected);
  });

  it('reads a Microsoft ADPCM extension only inside the fmt chunk', () => {
    const { bytes, expected } = encode(WAVE_FORMAT_MS_ADPCM, [left], rate, 256);
    // A 20-byte fmt chunk whose extension claims 4 bytes: the coefficients are not in it.
    const full = new Uint8Array(bytes);
    const cut = new Uint8Array(full.length - 30);
    cut.set(full.subarray(0, 40));
    cut.set(full.subarray(70), 40);
    const view = new DataView(cut.buffer);
    view.setUint32(16, 20, true);
    view.setUint16(36, 4, true);
    const info = adpcmWavInfo(cut.buffer)!;
    expect(info.totalSamples).toBe(4000);
    expect(info.coefficients).toEqual(MS_STANDARD_COEFFICIENTS);
    expect(decodeAdpcmWav(cut.buffer)!.channels).toEqual(expected);
  });

  it('decodes a cut-off file up to where it ends', () => {
    const { bytes, expected } = encode(WAVE_FORMAT_IMA_ADPCM, [left], rate, 256);
    const decoded = decodeAdpcmWav(bytes.slice(0, bytes.byteLength - 300))!;
    const n = decoded.channels[0].length;
    expect(n).toBeGreaterThan(2000);
    expect(n).toBeLessThan(left.length);
    expect(decoded.channels[0]).toEqual(expected[0].subarray(0, n));
  });

  it('hands ADPCM files to the recognizer at 16 kHz without the browser decoder', async () => {
    const samples = await decodeToPcm16k(wav(WAVE_FORMAT_MS_ADPCM, [left, right], rate, 512));
    expect(samples.length).toBe(Math.floor(((left.length - 1) * 16000) / rate) + 1);
  });

  it('resamples linearly', () => {
    expect(Array.from(resampleLinear(Float32Array.from([0, 1, 0]), 2, 4))).toEqual([
      0, 0.5, 1, 0.5, 0,
    ]);
  });
});
