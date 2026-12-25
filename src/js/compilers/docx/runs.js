/** Builders for `<w:r>` (a run: text with one formatting) and `<w:p>` (a paragraph of runs). */

import { escapeXml, textElement } from './xml.js';

/**
 * @typedef {object} Format
 * @property {boolean} [bold]
 * @property {boolean} [italic]
 * @property {boolean} [strike]
 * @property {boolean} [underline]
 * @property {boolean} [highlight]
 * @property {boolean} [small]
 * @property {'superscript'|'subscript'} [vertAlign]
 * @property {string} [charStyle] a character style id from styles.js
 * @property {string} [font]
 * @property {string} [color] six hex digits
 * @property {string} [fill] shading behind the text, six hex digits
 */

// The order of these is fixed by the schema.
function runProperties(format) {
  const out = [];
  if (format.charStyle) out.push(`<w:rStyle w:val="${format.charStyle}"/>`);
  if (format.font)
    out.push(`<w:rFonts w:ascii="${format.font}" w:hAnsi="${format.font}" w:cs="${format.font}"/>`);
  if (format.bold) out.push('<w:b/><w:bCs/>');
  if (format.italic) out.push('<w:i/><w:iCs/>');
  if (format.strike) out.push('<w:strike/>');
  if (format.color) out.push(`<w:color w:val="${format.color}"/>`);
  if (format.small) out.push('<w:sz w:val="18"/><w:szCs w:val="18"/>');
  if (format.highlight) out.push('<w:highlight w:val="yellow"/>');
  if (format.underline) out.push('<w:u w:val="single"/>');
  if (format.fill) out.push(`<w:shd w:val="clear" w:color="auto" w:fill="${format.fill}"/>`);
  if (format.vertAlign) out.push(`<w:vertAlign w:val="${format.vertAlign}"/>`);
  return out.length ? `<w:rPr>${out.join('')}</w:rPr>` : '';
}

/**
 * One run. Newlines and tabs in the text become `<w:br/>` and `<w:tab/>`, because Word treats
 * the characters themselves as ordinary spaces.
 * @param {string} text
 * @param {Format} [format]
 * @returns {string}
 */
export function run(text, format = {}) {
  const content = String(text)
    .split(/([\n\t])/)
    .map((part) => {
      if (part === '\n') return '<w:br/>';
      if (part === '\t') return '<w:tab/>';
      return part ? textElement(part) : '';
    })
    .join('');
  return content ? `<w:r>${runProperties(format)}${content}</w:r>` : '';
}

/**
 * @typedef {object} ParagraphProps
 * @property {string} [style] paragraph style id
 * @property {string} [align] left, center, right or both
 * @property {{numId: number, level: number}} [numbering]
 * @property {{left: number, hanging?: number}} [indent] twips
 * @property {string} [border] a whole `<w:pBdr>`
 * @property {boolean} [keepNext]
 */

/**
 * @param {string} content runs and other inline XML
 * @param {ParagraphProps} [props]
 * @returns {string}
 */
export function paragraph(content, props = {}) {
  const { style, align, numbering, indent, border, keepNext } = props;
  const out = [];
  if (style) out.push(`<w:pStyle w:val="${escapeXml(style)}"/>`);
  if (keepNext) out.push('<w:keepNext/>');
  if (numbering)
    out.push(
      `<w:numPr><w:ilvl w:val="${numbering.level}"/><w:numId w:val="${numbering.numId}"/></w:numPr>`
    );
  if (border) out.push(border);
  if (indent) {
    const hanging = indent.hanging ? ` w:hanging="${indent.hanging}"` : '';
    out.push(`<w:ind w:left="${indent.left}"${hanging}/>`);
  }
  if (align) out.push(`<w:jc w:val="${align}"/>`);
  return `<w:p>${out.length ? `<w:pPr>${out.join('')}</w:pPr>` : ''}${content}</w:p>`;
}
