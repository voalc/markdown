/**
 * OPC relationships: document.xml never holds an address or a file path, only an id ("rId3") that
 * a `.rels` part maps to the target. Hyperlinks, images, styles and footnotes all work this way.
 */

import { XML_HEADER, cleanXml, escapeXml } from './xml.js';

const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';

export const REL = {
  document: OFFICE + 'officeDocument',
  core: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
  styles: OFFICE + 'styles',
  settings: OFFICE + 'settings',
  numbering: OFFICE + 'numbering',
  footnotes: OFFICE + 'footnotes',
  image: OFFICE + 'image',
  hyperlink: OFFICE + 'hyperlink',
};

/**
 * An external target must be a valid URI, or Word reports the whole file as corrupt (a space in
 * a link is enough). Existing %XX escapes are kept.
 */
const toUri = (url) =>
  cleanXml(url)
    .replace(/%(?![0-9A-Fa-f]{2})/g, '%25')
    .replace(/[^\x21-\x7E]|["<>\\^`{|}]/gu, (ch) => encodeURIComponent(ch));

/**
 * One `.rels` part. The same target added twice gets the same id.
 * @returns {{add: (type: string, target: string, options?: {external?: boolean}) => string,
 *   size: () => number, toXml: () => string}}
 */
export function createRelationships() {
  const byKey = new Map();
  return {
    add(type, target, { external = false } = {}) {
      const uri = external ? toUri(target) : target;
      const key = `${type}\n${external}\n${uri}`;
      if (!byKey.has(key))
        byKey.set(key, { id: `rId${byKey.size + 1}`, type, target: uri, external });
      return byKey.get(key).id;
    },
    size: () => byKey.size,
    toXml() {
      const items = [...byKey.values()].map(
        ({ id, type, target, external }) =>
          `<Relationship Id="${id}" Type="${type}" Target="${escapeXml(target)}"${external ? ' TargetMode="External"' : ''}/>`
      );
      return `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.join('')}</Relationships>`;
    },
  };
}
