/**
 * A picture inside a line of text (`<w:drawing>` / `<wp:inline>`). Word measures pictures in
 * EMUs: 914400 to the inch, so 9525 to a CSS pixel and 635 to a twip.
 */

import { escapeXml } from './xml.js';

const EMU_PER_PIXEL = 9525;
const EMU_PER_TWIP = 635;
const PICTURE = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

/**
 * The size in EMUs, scaled down (keeping the aspect ratio) to fit the space there is.
 * @param {number} width CSS pixels
 * @param {number} height CSS pixels
 * @param {number} maxWidth twips
 * @param {number} maxHeight twips
 */
export function fitSize(width, height, maxWidth, maxHeight) {
  const cx = width * EMU_PER_PIXEL;
  const cy = height * EMU_PER_PIXEL;
  const scale = Math.min(1, (maxWidth * EMU_PER_TWIP) / cx, (maxHeight * EMU_PER_TWIP) / cy);
  return { cx: Math.max(1, Math.round(cx * scale)), cy: Math.max(1, Math.round(cy * scale)) };
}

/**
 * @param {{rId: string, id: number, name: string, alt: string, cx: number, cy: number}} picture
 *   rId points at the media file; id is unique among the drawings of the document
 * @returns {string} a run holding the picture
 */
export function drawingRun({ rId, id, name, alt, cx, cy }) {
  return (
    '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
    `<wp:extent cx="${cx}" cy="${cy}"/>` +
    `<wp:docPr id="${id}" name="Picture ${id}" descr="${escapeXml(alt)}"/>` +
    `<a:graphic><a:graphicData uri="${PICTURE}"><pic:pic>` +
    `<pic:nvPicPr><pic:cNvPr id="${id}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
  );
}
