// Reads back a Store-mode ZIP through its central directory, the way Word finds the entries.
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { crc32 } from '../src/js/compilers/docx/zip.js';

export function unzip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at) => view.getUint16(at, true);
  const u32 = (at) => view.getUint32(at, true);
  const text = new TextDecoder();
  const end = bytes.length - 22;
  assert.equal(u32(end), 0x06054b50, 'end of central directory');
  const files = new Map();
  let at = u32(end + 16);
  for (let i = 0; i < u16(end + 10); i++) {
    assert.equal(u32(at), 0x02014b50, 'central header');
    assert.equal(u16(at + 8), 0x0800, 'UTF-8 flag');
    assert.equal(u16(at + 10), 0, 'Store mode');
    const size = u32(at + 24);
    const nameLength = u16(at + 28);
    const local = u32(at + 42);
    const name = text.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    assert.equal(u32(local), 0x04034b50, 'local header');
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    const data = bytes.subarray(start, start + size);
    assert.equal(crc32(data), u32(at + 16), `CRC of ${name}`);
    files.set(name, { data, text: () => text.decode(data) });
    at += 46 + nameLength + u16(at + 30) + u16(at + 32);
  }
  return files;
}

/** The parts of a .docx as parsed XML documents, after checking that every one of them parses. */
export function openDocx(bytes) {
  const { DOMParser } = new JSDOM('').window;
  const files = unzip(bytes);
  const parts = new Map();
  for (const [name, file] of files) {
    if (!/\.(xml|rels)$/.test(name)) continue;
    const xml = new DOMParser().parseFromString(file.text(), 'application/xml');
    assert.equal(xml.getElementsByTagName('parsererror').length, 0, name);
    parts.set(name, xml);
  }
  return { files, parts, body: parts.get('word/document.xml').getElementsByTagName('w:body')[0] };
}

/** All elements of this name under a node, as an array. */
export const all = (node, name) => [...node.getElementsByTagName(name)];

/** The `w:val` of the first element of this name under a node, or undefined. */
export const val = (node, name) => all(node, name)[0]?.getAttribute('w:val');

/** The visible text of a paragraph or run, with tabs and line breaks. */
export const textOf = (node) =>
  all(node, '*')
    .map((el) => {
      if (el.tagName === 'w:t') return el.textContent;
      if (el.tagName === 'w:br') return '\n';
      return el.tagName === 'w:tab' && el.parentNode.tagName === 'w:r' ? '\t' : '';
    })
    .join('');
