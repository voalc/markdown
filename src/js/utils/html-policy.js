/**
 * The one place that decides which HTML tags and attributes are unsafe. Pure functions, no DOM
 * (like safe-url.js), so the parser, every compiler and the tests all ask the same question.
 *
 * Policy: nothing is ever deleted from the source or the AST. The parser LABELS unsafe tags
 * (`unsafe: 1` on the element) and unsafe attributes (`u: '<reason>'` on the attribute), and the
 * compilers leave labelled things out of their output. An extension (`rawHtml`) can ask a
 * compiler to keep them (`options.allowUnsafe`). Everything not listed here passes through as written.
 */

import { isUnsafeUrl } from './safe-url.js';
import { decodeEntity } from './entities.js';

/**
 * Tags that can run code, load other pages, change how the page behaves or smuggle markup past
 * a sanitizer (svg/math/template are classic mutation-XSS vectors, so they are listed too).
 */
export const PROHIBITED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'embed',
  'object',
  'applet',
  'link',
  'meta',
  'base',
  'svg',
  'math',
  'template',
  'portal',
  'noembed',
  'noframes',
]);

/** Prohibited tags whose CONTENT is code, not text, so it is filtered out too. Other tags keep their text. */
const CODE_CONTENT_TAGS = new Set(['script', 'style', 'template']);

/** Attributes that hold an address. `javascript:` (and `data:`, except for pictures) is unsafe in them. */
const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'srcset',
  'action',
  'formaction',
  'poster',
  'background',
  'cite',
  'data',
  'longdesc',
  'ping',
  'manifest',
  'codebase',
  'xlink:href',
]);

/** True when `name` (any case) is a tag we never pass through. A colon means a namespace (`svg:script`). */
export const isProhibitedTag = (name) => {
  const lower = String(name).toLowerCase();
  return PROHIBITED_TAGS.has(lower) || lower.includes(':');
};

/** True when the content of this prohibited tag is code and must be filtered out along with the tag. */
export const hidesContent = (name) => CODE_CONTENT_TAGS.has(String(name).toLowerCase());

/**
 * Decode what a browser would decode in an attribute value before reading its address, so
 * `&#106;avascript&colon;` cannot hide a script address. Numeric references work without `;`.
 */
export function decodeForUrl(value) {
  return String(value)
    .replace(/&(?:Tab|NewLine);/gi, '')
    .replace(/&colon;/gi, ':')
    .replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, digits) => {
      const code = digits[0] === 'x' || digits[0] === 'X' ? parseInt(digits.slice(1), 16) : +digits;
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&[A-Za-z][A-Za-z0-9]*;/g, (entity) => decodeEntity(entity));
}

/** Whether `url` in attribute `name` of `<tag>` may be a picture source (so `data:` is fine there). */
const isPictureSource = (tag, name) =>
  ['src', 'srcset', 'poster'].includes(name) && ['img', 'source', 'video', 'input'].includes(tag);

/**
 * Why an attribute is unsafe, or null when it passes through.
 * @param {string} tag lower-case tag name
 * @param {string} name attribute name, any case
 * @param {string|null} value attribute value as written in the source (entities not decoded), null if it has none
 * @returns {'event-handler'|'srcdoc'|'unsafe-url'|'unsafe-style'|null}
 */
export function unsafeAttributeReason(tag, name, value) {
  const attr = String(name).toLowerCase();
  if (attr.startsWith('on')) return 'event-handler';
  if (attr === 'srcdoc') return 'srcdoc';
  if (value === null || value === undefined) return null;
  const decoded = decodeForUrl(value);
  if (URL_ATTRIBUTES.has(attr)) {
    const candidates = attr === 'srcset' ? decoded.split(',') : [decoded];
    if (candidates.some((url) => isUnsafeUrl(url, isPictureSource(tag, attr)))) return 'unsafe-url';
  }
  if (attr === 'style' && /expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(decoded)) {
    return 'unsafe-style';
  }
  return null;
}
