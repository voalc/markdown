/** Small XML helpers shared by every part of the .docx writer. No DOM, so they run in Node. */

export const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * Characters XML 1.0 cannot hold at all, even escaped (control characters, lone surrogates).
 * One of them anywhere makes Word refuse the whole file.
 */
const NOT_XML = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** @param {string} text @returns {string} the text without characters XML cannot hold */
export const cleanXml = (text) => String(text).replace(NOT_XML, '');

/** @param {string} text @returns {string} safe inside an element or a double-quoted attribute */
export const escapeXml = (text) => cleanXml(text).replace(/[&<>"]/g, (ch) => ESCAPES[ch]);

/**
 * A `<w:t>` element. `xml:space="preserve"` is needed or Word drops leading and trailing spaces,
 * which would glue "a **bold** word" together. Tabs and line breaks are not handled here: they
 * are elements of their own (`<w:tab/>`, `<w:br/>`) in a run.
 * @param {string} text
 */
export const textElement = (text) => `<w:t xml:space="preserve">${escapeXml(text)}</w:t>`;
