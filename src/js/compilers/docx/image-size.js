/**
 * The type and pixel size of a PNG, GIF or JPEG, read from its header. Word needs the size up
 * front, and the type is taken from the bytes because a `data:` address can claim anything.
 */

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF = [0x47, 0x49, 0x46, 0x38]; // "GIF8"

const startsWith = (data, signature) => signature.every((byte, i) => data[i] === byte);

/** JPEG is a chain of segments; the size is in the "start of frame" one (C0-CF, three excepted). */
function jpegSize(data, view) {
  let at = 2;
  while (at + 9 <= data.length && data[at] === 0xff) {
    const marker = data[at + 1];
    if (marker === 0xff)
      at += 1; // padding
    else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9))
      at += 2; // no length
    else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    else at += 2 + view.getUint16(at + 2);
  }
  return null;
}

/**
 * @param {Uint8Array} data
 * @returns {{type: 'png'|'gif'|'jpeg', width: number, height: number}|null}
 */
export function imageSize(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let found = null;
  if (startsWith(data, PNG) && data.length >= 24)
    found = { type: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  else if (startsWith(data, GIF) && data.length >= 10)
    found = { type: 'gif', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  else if (data[0] === 0xff && data[1] === 0xd8) {
    const size = jpegSize(data, view);
    if (size) found = { type: 'jpeg', ...size };
  }
  return found && found.width > 0 && found.height > 0 ? found : null;
}
