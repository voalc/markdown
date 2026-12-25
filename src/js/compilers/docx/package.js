/**
 * Assembles the parts of a .docx: content types, relationships, the document wrapper and the
 * core properties, then zips them. The compilers only produce the XML that goes inside.
 */

import { zipStore } from './zip.js';
import { XML_HEADER, escapeXml } from './xml.js';
import { REL, createRelationships } from './relationships.js';

/** A4 with 1 inch margins, in twips (1/1440 inch). Tables and pictures are sized from these. */
export const PAGE = { width: 11906, height: 16838, margin: 1440 };
export const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin;

/** Every namespace the body may use, declared once on the root element. */
export const NAMESPACES = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
  // Check boxes are a Word 2010 addition; older readers are told to skip what they do not know.
  'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"',
  'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"',
  'mc:Ignorable="w14"',
].join(' ');

const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif' };

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const CORE_TYPE = 'application/vnd.openxmlformats-package.core-properties+xml';

function contentTypes(parts, media) {
  const extensions = new Set(media.map(({ name }) => name.split('.').pop()));
  const defaults = [
    ['rels', 'application/vnd.openxmlformats-package.relationships+xml'],
    ['xml', 'application/xml'],
    ...[...extensions].map((extension) => {
      if (!IMAGE_TYPES[extension]) throw new Error(`unsupported picture type: ${extension}`);
      return [extension, IMAGE_TYPES[extension]];
    }),
  ];
  const overrides = [
    ['/word/document.xml', WORD + 'document.main+xml'],
    ...parts.map((part) => [`/word/${part}.xml`, `${WORD}${part}+xml`]),
    ['/docProps/core.xml', CORE_TYPE],
  ];
  return (
    `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    defaults.map(([ext, type]) => `<Default Extension="${ext}" ContentType="${type}"/>`).join('') +
    overrides
      .map(([name, type]) => `<Override PartName="${name}" ContentType="${type}"/>`)
      .join('') +
    '</Types>'
  );
}

const documentXml = (body) => {
  const { width, height, margin } = PAGE;
  return (
    `${XML_HEADER}<w:document ${NAMESPACES}><w:body>${body}` +
    `<w:sectPr><w:pgSz w:w="${width}" w:h="${height}"/>` +
    `<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="720" w:footer="720" w:gutter="0"/>` +
    '</w:sectPr></w:body></w:document>'
  );
};

const coreXml = (title) =>
  `${XML_HEADER}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title></cp:coreProperties>`;

/**
 * Build the .docx bytes.
 * @param {object} content
 * @param {string} content.body XML of the block elements inside `<w:body>`
 * @param {string} content.styles the whole styles.xml
 * @param {string} [content.settings] the whole settings.xml
 * @param {string} [content.numbering] the whole numbering.xml
 * @param {string} [content.footnotes] the whole footnotes.xml
 * @param {ReturnType<typeof createRelationships>} [content.relationships] links and pictures used
 *   by the body; the parts above are added to it here
 * @param {ReturnType<typeof createRelationships>} [content.footnoteRelationships] links used
 *   inside footnotes, which have a relationship part of their own
 * @param {{name: string, data: Uint8Array}[]} [content.media] pictures, stored in word/media/
 * @param {string} [content.title]
 * @returns {Uint8Array}
 */
export function buildPackage(content) {
  const { body, styles, settings, numbering, footnotes, title = '', media = [] } = content;
  const relationships = content.relationships ?? createRelationships();
  const parts = Object.entries({ styles, settings, numbering, footnotes }).filter(([, xml]) => xml);
  for (const [part] of parts) relationships.add(REL[part], `${part}.xml`);

  const root = createRelationships();
  root.add(REL.document, 'word/document.xml');
  root.add(REL.core, 'docProps/core.xml');

  const names = parts.map(([part]) => part);
  const files = [
    { name: '[Content_Types].xml', data: contentTypes(names, media) },
    { name: '_rels/.rels', data: root.toXml() },
    { name: 'docProps/core.xml', data: coreXml(title) },
    { name: 'word/document.xml', data: documentXml(body) },
    { name: 'word/_rels/document.xml.rels', data: relationships.toXml() },
    ...parts.map(([part, xml]) => ({ name: `word/${part}.xml`, data: xml })),
    ...media.map(({ name, data }) => ({ name: `word/media/${name}`, data })),
  ];
  if (footnotes && content.footnoteRelationships?.size())
    files.push({
      name: 'word/_rels/footnotes.xml.rels',
      data: content.footnoteRelationships.toXml(),
    });
  return zipStore(files);
}
