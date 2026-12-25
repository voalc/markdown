/**
 * A drawn Mermaid SVG -> PNG bytes, for Word documents. The SVG is painted on a canvas that is
 * never shown; it is handed over as a `data:` address, so nothing is requested from the network.
 */

/** Twice the display size, so the picture stays sharp on paper and when zoomed. */
const SCALE = 2;
/** Phones refuse canvases much larger than this on a side. */
const MAX_SIDE = 4096;

/**
 * The SVG as standalone XML with a fixed size. Mermaid writes `width="100%"`, which gives a
 * picture no size of its own, so it is taken from the viewBox.
 */
function sizedSvg(svgText) {
  const svg = new DOMParser().parseFromString(svgText, 'text/html').querySelector('svg');
  const box = svg
    ?.getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const width = box?.[2];
  const height = box?.[3];
  if (!(width > 0 && height > 0)) return null;
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.style.maxWidth = 'none';
  return { width, height, xml: new XMLSerializer().serializeToString(svg) };
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('The diagram could not be drawn.'));
    image.src = src;
  });

/**
 * @param {string} svgText
 * @returns {Promise<{data: Uint8Array, width: number, height: number}|null>} the PNG and the size
 *   to show it at in CSS pixels, or null when the browser cannot make it (the export then keeps
 *   the diagram's source)
 */
export async function svgToPng(svgText) {
  try {
    const svg = sizedSvg(svgText);
    if (!svg) return null;
    const { width, height, xml } = svg;
    const image = await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml));
    const scale = Math.min(SCALE, MAX_SIDE / width, MAX_SIDE / height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const paint = canvas.getContext('2d');
    paint.fillStyle = '#fff';
    paint.fillRect(0, 0, canvas.width, canvas.height);
    paint.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Throws, or yields nothing, where the browser will not let an SVG's pixels be read back.
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob && { data: new Uint8Array(await blob.arrayBuffer()), width, height };
  } catch {
    return null;
  }
}
