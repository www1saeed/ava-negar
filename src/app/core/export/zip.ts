export interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** 1 January 1980, the start of the format's calendar: the same content gives the same file. */
const DOS_DATE = 0x21;

/** A ZIP archive without compression: enough for the few kilobytes of a text document. */
export function zip(entries: readonly ZipEntry[]): Uint8Array<ArrayBuffer> {
  const names = entries.map((e) => new TextEncoder().encode(e.name));
  const size = entries.reduce((n, e, i) => n + 76 + 2 * names[i].length + e.data.length, 22);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => (view.setUint16(at, v, true), (at += 2));
  const u32 = (v: number) => (view.setUint32(at, v, true), (at += 4));
  const bytes = (b: Uint8Array) => (out.set(b, at), (at += b.length));
  /** What the local and the central header have in common. */
  const common = (i: number, crc: number) => {
    u16(20); // version needed
    u16(0x0800); // names in UTF-8
    u16(0); // stored
    u16(0); // time
    u16(DOS_DATE);
    u32(crc);
    u32(entries[i].data.length);
    u32(entries[i].data.length);
    u16(names[i].length);
    u16(0); // extra field
  };

  const crcs = entries.map((e) => crc32(e.data));
  const offsets = entries.map((e, i) => {
    const offset = at;
    u32(0x04034b50);
    common(i, crcs[i]);
    bytes(names[i]);
    bytes(e.data);
    return offset;
  });
  const directory = at;
  entries.forEach((_, i) => {
    u32(0x02014b50);
    u16(20); // version made by
    common(i, crcs[i]);
    u16(0); // comment
    u16(0); // disk
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(offsets[i]);
    bytes(names[i]);
  });
  const directorySize = at - directory;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(entries.length);
  u16(entries.length);
  u32(directorySize);
  u32(directory);
  u16(0);
  return out;
}
