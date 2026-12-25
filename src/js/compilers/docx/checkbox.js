/**
 * A task box as a Word check box content control, so a click ticks it in the document. An app
 * without content controls still shows the box character inside it.
 */

import { run } from './runs.js';

const FONT = 'Segoe UI Symbol';
const CHECKED = '2611'; // ☑
const UNCHECKED = '2610'; // ☐

const state = (name, code) => `<w14:${name} w14:val="${code}" w14:font="${FONT}"/>`;

/**
 * @param {boolean} checked
 * @returns {string} XML that sits among the runs of a paragraph
 */
export function checkBox(checked) {
  const symbol = String.fromCodePoint(parseInt(checked ? CHECKED : UNCHECKED, 16));
  return (
    '<w:sdt><w:sdtPr><w14:checkbox>' +
    `<w14:checked w14:val="${checked ? 1 : 0}"/>` +
    state('checkedState', CHECKED) +
    state('uncheckedState', UNCHECKED) +
    `</w14:checkbox></w:sdtPr><w:sdtContent>${run(symbol, { font: FONT })}</w:sdtContent></w:sdt>`
  );
}
