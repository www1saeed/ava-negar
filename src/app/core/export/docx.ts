import { zip } from './zip';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAIN = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

const CONTENT_TYPES = `${HEAD}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${MAIN}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${MAIN}.styles+xml"/></Types>`;
const relationship = (type: string, target: string) =>
  `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE}/${type}" Target="${target}"/></Relationships>`;
/** Size 14 for complex scripts (`szCs` counts half points), Persian for the spell checker. */
const STYLES = `${HEAD}<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="28"/><w:szCs w:val="28"/><w:lang w:val="en-US" w:bidi="fa-IR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>`;

/** Without the characters XML does not allow at all, with the ones it reserves escaped. */
const escapeXml = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** A Word document with one right-to-left paragraph per line of the text. */
export function toDocx(text: string): Uint8Array<ArrayBuffer> {
  const paragraphs = text
    .toWellFormed()
    .split(/\r\n|\r|\n/)
    .map(
      (line) =>
        `<w:p><w:pPr><w:bidi/></w:pPr>${
          line
            ? `<w:r><w:rPr><w:rtl/></w:rPr><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`
            : ''
        }</w:p>`,
    )
    .join('');
  const document = `${HEAD}<w:document xmlns:w="${W}"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>`;
  const encoder = new TextEncoder();
  return zip(
    [
      ['[Content_Types].xml', CONTENT_TYPES],
      ['_rels/.rels', relationship('officeDocument', 'word/document.xml')],
      ['word/_rels/document.xml.rels', relationship('styles', 'styles.xml')],
      ['word/document.xml', document],
      ['word/styles.xml', STYLES],
    ].map(([name, content]) => ({ name, data: encoder.encode(content) })),
  );
}
