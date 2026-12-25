/**
 * styles.xml for one export theme, and the look (fonts, colours) the other modules take from it.
 *
 * Named styles rather than direct formatting wherever Word has the idea, so the reader can
 * restyle the whole document in one place, and `Heading1`-`Heading6` feed the Navigation pane.
 * The order of elements inside `<w:pPr>` and `<w:rPr>` is fixed by the schema: Word rejects a
 * file that has them out of order.
 */

import { getTheme } from '../themes.js';
import { XML_HEADER } from './xml.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Heading sizes as multiples of the text size, as in the HTML export. */
const HEADING_SCALE = [2, 1.5, 1.25, 1, 0.9, 0.9];

/** A colour as Word writes it: six hex digits without "#". */
const hex = (color) => color.replace('#', '').toUpperCase();

/**
 * The colours and fonts of an export theme. Dark themes fall back to the GitHub one: paper is
 * white, and light text on it would be invisible.
 * @param {string} [themeId] an id from compilers/themes.js
 */
export function docxLook(themeId) {
  const chosen = getTheme(themeId);
  const theme = chosen.dark ? getTheme('github') : chosen;
  const colors = Object.fromEntries(
    Object.entries(theme.colors).map(([name, value]) => [name, hex(value)])
  );
  colors.heading ??= colors.text;
  const alerts = Object.fromEntries(
    Object.entries(theme.alerts).map(([kind, value]) => [kind, hex(value)])
  );
  // Word cannot take a CSS font stack, so pick a font that ships with Office for each kind.
  const font =
    theme.id === 'mono' ? 'Consolas' : /Georgia/.test(theme.font) ? 'Georgia' : 'Calibri';
  return {
    colors,
    alerts,
    font,
    mono: 'Consolas',
    // Word counts in half points: 16px = 12pt = 24.
    size: Math.round(parseInt(theme.size, 10) * 1.5),
    rules: theme.rules !== false,
  };
}

const fonts = (name) =>
  `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:eastAsia="${name}" w:cs="${name}"/>`;

const shading = (fill) => `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>`;

/**
 * A bottom line under a paragraph. Word draws neighbouring paragraphs with equal borders as one
 * group, with a single line at its end; the `between` border keeps a line under each of them.
 */
export const bottomRule = (color) => {
  const side = (name) => `<w:${name} w:val="single" w:sz="6" w:space="4" w:color="${color}"/>`;
  return `<w:pBdr>${side('bottom')}${side('between')}</w:pBdr>`;
};

const style = (type, id, name, { basedOn, next, pPr = '', rPr = '', extra = '' } = {}) =>
  `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>` +
  (basedOn ? `<w:basedOn w:val="${basedOn}"/>` : '') +
  (next ? `<w:next w:val="${next}"/>` : '') +
  `<w:qFormat/>${extra}${pPr && `<w:pPr>${pPr}</w:pPr>`}${rPr && `<w:rPr>${rPr}</w:rPr>`}</w:style>`;

function headingStyle(look, scale, index) {
  const level = index + 1;
  const color = level === 6 ? look.colors.muted : look.colors.heading;
  const size = Math.round(look.size * scale);
  const border = look.rules && level <= 2 ? bottomRule(look.colors.border) : '';
  return style('paragraph', `Heading${level}`, `heading ${level}`, {
    basedOn: 'Normal',
    next: 'Normal',
    pPr: `<w:keepNext/><w:keepLines/>${border}<w:spacing w:before="280" w:after="140"/><w:outlineLvl w:val="${index}"/>`,
    rPr: `<w:b/><w:bCs/><w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/>`,
  });
}

/**
 * @param {string} [themeId] an id from compilers/themes.js
 * @returns {string} the whole styles.xml
 */
export function stylesXml(themeId) {
  const look = docxLook(themeId);
  const { colors, size, mono } = look;
  const codeSize = Math.round(size * 0.85);
  const defaults =
    `<w:docDefaults><w:rPrDefault><w:rPr>${fonts(look.font)}<w:color w:val="${colors.text}"/>` +
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:rPrDefault>` +
    '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>';
  const styles = [
    style('paragraph', 'Normal', 'Normal', {}).replace(
      'w:styleId="Normal"',
      'w:default="1" w:styleId="Normal"'
    ),
    ...HEADING_SCALE.map((scale, index) => headingStyle(look, scale, index)),
    // Tight lists: contextualSpacing removes the space only between paragraphs of this style.
    style('paragraph', 'ListParagraph', 'List Paragraph', {
      basedOn: 'Normal',
      pPr: '<w:contextualSpacing/>',
    }),
    style('paragraph', 'Quote', 'Quote', {
      basedOn: 'Normal',
      rPr: `<w:color w:val="${colors.muted}"/>`,
    }),
    style('paragraph', 'CodeBlock', 'Code Block', {
      basedOn: 'Normal',
      pPr: '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>',
      rPr: `${fonts(mono)}<w:sz w:val="${codeSize}"/><w:szCs w:val="${codeSize}"/>`,
    }),
    // The thin paragraph after a box: it gives room below it and keeps two tables apart.
    style('paragraph', 'Spacer', 'Spacer', {
      basedOn: 'Normal',
      pPr: '<w:spacing w:after="0" w:line="160" w:lineRule="exact"/>',
      rPr: '<w:sz w:val="12"/><w:szCs w:val="12"/>',
    }),
    style('paragraph', 'TableText', 'Table Text', {
      basedOn: 'Normal',
      pPr: '<w:spacing w:after="0"/>',
    }),
    style('character', 'Hyperlink', 'Hyperlink', {
      rPr: `<w:color w:val="${colors.accent}"/><w:u w:val="single"/>`,
    }),
    // No size on the character styles, so code inside a heading stays heading sized.
    style('character', 'InlineCode', 'Inline Code', {
      rPr: `${fonts(mono)}${shading(colors.code)}`,
    }),
    style('character', 'Kbd', 'Keyboard', {
      rPr: `${fonts(mono)}<w:bdr w:val="single" w:sz="4" w:space="1" w:color="${colors.border}"/>${shading(colors.code)}`,
    }),
  ];
  return `${XML_HEADER}<w:styles xmlns:w="${W}">${defaults}${styles.join('')}</w:styles>`;
}
