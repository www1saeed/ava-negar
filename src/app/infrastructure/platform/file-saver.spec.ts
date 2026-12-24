import { toBase64 } from './file-saver';

describe('toBase64', () => {
  it('encodes long data in pieces without a seam', () => {
    const data = Uint8Array.from({ length: 100_001 }, (_, i) => i % 256);
    const back = Uint8Array.from(atob(toBase64(data)), (c) => c.charCodeAt(0));
    expect(back).toEqual(data);
  });
});
