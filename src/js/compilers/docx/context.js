/** What the compiler collects while it walks the tree: relationships, pictures and lists. */

import { REL, createRelationships } from './relationships.js';
import { createNumbering } from './numbering.js';
import { docxLook } from './styles.js';
import { createAnchors } from './anchors.js';
import { readDataImage } from './images.js';
import { imageSize } from './image-size.js';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const isPng = (data) =>
  data instanceof Uint8Array && PNG_SIGNATURE.every((byte, i) => data[i] === byte);

const isUsable = (picture) => isPng(picture?.data) && picture.width > 0 && picture.height > 0;

/**
 * @typedef {{data: Uint8Array, width: number, height: number}} Diagram
 *   a PNG, with the size to show it at in CSS pixels (the bitmap itself may be 2x)
 */

/**
 * @param {object} options
 * @param {string} [options.theme] an id from compilers/themes.js
 * @param {Map<string, Diagram>|Diagram[]} [options.mermaidImages] drawn Mermaid diagrams, by
 *   source text, or as an array in the order of findMermaidCodes() (compilers/document.js)
 * @param {string[]} [options.mermaidCodes] that order, needed for the array form
 * @param {Map<string, Uint8Array>} [options.pictures] PNG, JPEG or GIF bytes by address
 * @param {object[]} [options.blocks] the document, to find what `#name` links point at
 */
export function createContext({ theme, mermaidImages, mermaidCodes = [], pictures, blocks } = {}) {
  const relationships = createRelationships();
  const media = [];
  const added = new Map(); // picture bytes -> its file name and relationship id
  const read = new Map(); // address -> the picture in it, or null
  let drawings = 0;

  return {
    look: docxLook(theme),
    relationships,
    media,
    numbering: createNumbering(),
    anchors: createAnchors(blocks),
    /** The picture of an address: one handed in, or a `data:` one. Decoded once; else null. */
    picture(url) {
      if (!read.has(url)) {
        const data = pictures?.get(url);
        const size = data && imageSize(data);
        read.set(url, size ? { data, ...size } : readDataImage(url));
      }
      return read.get(url);
    },
    nextDrawingId: () => ++drawings,
    /** Store a picture once, however often it is used. */
    addPicture(data, extension) {
      let picture = added.get(data);
      if (!picture) {
        const name = `image${media.length + 1}.${extension}`;
        media.push({ name, data });
        picture = { name, rId: relationships.add(REL.image, `media/${name}`) };
        added.set(data, picture);
      }
      return picture;
    },
    /** The drawn picture of a Mermaid source, or null to show the source as code. */
    diagram(code) {
      if (!mermaidImages) return null;
      const picture = Array.isArray(mermaidImages)
        ? mermaidImages[mermaidCodes.indexOf(code)]
        : mermaidImages.get(code);
      return isUsable(picture) ? picture : null;
    },
  };
}
