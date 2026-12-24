import { runs, toDocx } from './docx';
import { crc32 } from './zip';

/** The files of an archive without compression, read by its central directory. */
function unzip(file: Uint8Array): Record<string, string> {
  const view = new DataView(file.buffer);
  const end = file.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  let at = view.getUint32(end + 16, true);
  const files: Record<string, string> = {};
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(file.subarray(at + 46, at + 46 + nameLength));
    const local = view.getUint32(at + 42, true);
    const data = file.subarray(local + 30 + nameLength, local + 30 + nameLength + size);
    expect(crc32(data)).toBe(view.getUint32(at + 16, true));
    files[name] = new TextDecoder().decode(data);
    at += 46 + nameLength;
  }
  expect(at).toBe(end);
  return files;
}

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');

describe('toDocx', () => {
  it('has the known checksum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes one right-to-left paragraph per line', () => {
    const files = unzip(toDocx('سلام می\u200cروم\n\r\nخط سوم'));
    expect(Object.keys(files)[0]).toBe('[Content_Types].xml');
    for (const xml of Object.values(files)) {
      expect(parse(xml).getElementsByTagName('parsererror')).toHaveLength(0);
    }
    const paragraphs = [...parse(files['word/document.xml']).getElementsByTagName('w:p')];
    expect(paragraphs.map((p) => p.textContent)).toEqual(['سلام می\u200cروم', '', 'خط سوم']);
    expect(paragraphs.every((p) => p.getElementsByTagName('w:bidi').length === 1)).toBe(true);
  });

  it('marks only the Persian pieces as right-to-left', () => {
    expect(runs('با Word 2026 (beta) در (PDF) ۱۲')).toEqual([
      { text: 'با ', rtl: true },
      { text: 'Word 2026 (beta)', rtl: false },
      { text: ' در (', rtl: true },
      { text: 'PDF', rtl: false },
      { text: ') ۱۲', rtl: true },
    ]);
    expect(runs('')).toEqual([]);
  });

  it('stays readable with reserved, forbidden and broken characters', () => {
    const xml = unzip(toDocx('a <b> & "c"\u0001\ufffe \ud800'))['word/document.xml'];
    expect(parse(xml).getElementsByTagName('w:p')[0].textContent).toBe('a <b> & "c" \ufffd');
  });
});
