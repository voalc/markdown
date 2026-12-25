/**
 * Pictures in the document. Nothing is fetched here (the app may hand pictures in), and no
 * relationship points outside the file, so opening the document makes no request either.
 */

import { imageSize } from './image-size.js';
import { fitSize, drawingRun } from './drawing.js';
import { PAGE } from './package.js';

const DATA_IMAGE = /^\s*data:image\/(?:png|jpe?g|gif);base64,/i;

/** The tallest a picture may be (twips), leaving room for the line it sits in. */
export const MAX_PICTURE_HEIGHT = PAGE.height - 2 * PAGE.margin - 400;

/** @returns {{data: Uint8Array, type: string, width: number, height: number}|null} */
export function readDataImage(url) {
  const head = DATA_IMAGE.exec(url);
  if (!head) return null;
  try {
    const base64 = url
      .slice(head[0].length)
      .replace(/%(0A|0D|20)/gi, '')
      .replace(/\s+/g, '');
    const data = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
    const size = imageSize(data);
    return size && { data, ...size };
  } catch {
    return null; // not base64
  }
}

/** `width="200"` or `width="50%"` as CSS pixels, or null. */
function length(value, available) {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(px|%)?\s*$/.exec(value ?? '');
  if (!match || !Number(match[1])) return null;
  return match[2] === '%' ? (Number(match[1]) / 100) * available : Number(match[1]);
}

/**
 * @param {object} image
 * @param {string} image.url
 * @param {string} image.alt
 * @param {string} [image.width] as an `<img>` attribute
 * @param {string} [image.height]
 * @param {ReturnType<import('./context.js').createContext>} context
 * @param {number} maxWidth twips
 * @returns {string|null} a run holding the picture, or null when it cannot be embedded
 */
export function pictureRun({ url, alt, width, height }, context, maxWidth) {
  const picture = context.picture(url);
  if (!picture) return null;
  let w = length(width, maxWidth / 15); // 15 twips to a CSS pixel
  let h = length(height, MAX_PICTURE_HEIGHT / 15);
  // One side given: the other keeps the picture's shape.
  w ??= h ? (h * picture.width) / picture.height : picture.width;
  h ??= (w * picture.height) / picture.width;
  const { name, rId } = context.addPicture(picture.data, picture.type);
  return drawingRun({
    rId,
    name,
    id: context.nextDrawingId(),
    alt,
    ...fitSize(w, h, maxWidth, MAX_PICTURE_HEIGHT),
  });
}
