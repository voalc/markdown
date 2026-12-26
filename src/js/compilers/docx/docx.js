/**
 * DOCX compiler: AST -> the bytes of a Word document. Pure, so it runs in Node and in workers;
 * nothing is fetched. Pass the tree as parsed, not lowered for HTML: extension nodes are read
 * directly.
 */

import { expandFootnotes } from '../../parser/footnotes.js';
import { blocksOf } from '../ast.js';
import { findMermaidCodes } from '../document.js';
import { documentTitle } from '../../utils/file-names.js';
import { blocksToDocx } from './blocks.js';
import { createContext } from './context.js';
import { stylesXml } from './styles.js';
import { buildPackage, TEXT_WIDTH } from './package.js';
import { SETTINGS_XML } from './settings.js';

/**
 * @param {object|object[]} ast a `doc` node (from parse) or an array of blocks
 * @param {object} [options]
 * @param {string} [options.title] document title (default: the first heading)
 * @param {string} [options.theme] an id from compilers/themes.js; dark themes use GitHub's colours
 * @param {Map<string, import('./context.js').Diagram>|import('./context.js').Diagram[]} [options.mermaidImages]
 *   drawn Mermaid diagrams; a diagram without a usable PNG stays a code block
 * @param {Map<string, Uint8Array>} [options.pictures] bytes of pictures the caller already has,
 *   by address
 * @returns {Uint8Array}
 */
export function toDocx(ast, options = {}) {
  const mark = (n) => ({ t: 'sup', c: [{ t: 'text', v: String(n) }] });
  const blocks = expandFootnotes(blocksOf(ast), mark);
  const { theme, mermaidImages, pictures } = options;
  const mermaidCodes = Array.isArray(mermaidImages) ? findMermaidCodes(blocks) : [];
  const context = createContext({ theme, mermaidImages, mermaidCodes, pictures, blocks });
  const body = blocksToDocx(blocks, context, { width: TEXT_WIDTH, indent: 0, depth: 0 });
  return buildPackage({
    body: body || '<w:p/>',
    styles: stylesXml(theme),
    settings: SETTINGS_XML,
    numbering: context.numbering.toXml(),
    relationships: context.relationships,
    media: context.media,
    title: options.title ?? (documentTitle(blocks) || 'Document'),
  });
}
