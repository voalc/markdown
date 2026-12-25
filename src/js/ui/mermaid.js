/**
 * Mermaid diagrams in the preview. The library (~2 MB) is NOT bundled: it is fetched
 * from a CDN the first time a ```mermaid block appears. Rendered SVGs are cached so
 * typing elsewhere does not redraw them.
 */

import { pv } from './dom.js';
import { isDark } from './theme.js';

/* mermaid (library is loaded on demand) */
const MMV = 'https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js';
// The browser refuses a file that differs by one byte. Change it together with the version:
// npm pack mermaid@<version>, then openssl dgst -sha384 -binary <mermaid.min.js> | openssl base64 -A
const MMV_INTEGRITY = 'sha384-WmdflGW9aGfoBdHc4rRyWzYuAjEmDwMdGdiPNacbwfGKxBW/SO6guzuQ76qjnSlr';
let mmLoad = null,
  mmN = 0,
  mmT;
const mmCache = new Map();
// The library has one global configuration, so setting it and drawing must not be interleaved
// between the preview and an export.
let mmQueue = Promise.resolve();
function mmDraw(m, config, id, code) {
  const draw = () => {
    m.initialize({ startOnLoad: false, securityLevel: 'strict', ...config });
    return m.render(id, code);
  };
  const result = mmQueue.then(draw);
  mmQueue = result.catch(() => {});
  return result;
}
const MM_CACHE_LIMIT = 40;
/** Keep a drawn diagram so typing elsewhere does not redraw it (oldest ones are dropped). */
function mmRemember(key, svg) {
  mmCache.set(key, svg);
  if (mmCache.size > MM_CACHE_LIMIT) mmCache.delete(mmCache.keys().next().value);
}
function mmLib() {
  if (window.mermaid) return Promise.resolve(window.mermaid);
  if (!mmLoad)
    mmLoad = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.integrity = MMV_INTEGRITY;
      s.crossOrigin = 'anonymous'; // without this a CDN file cannot be checked
      s.src = MMV;
      s.onload = () => ok(window.mermaid);
      s.onerror = () => {
        mmLoad = null;
        no(new Error('Could not load the Mermaid library (check your connection).'));
      };
      document.head.appendChild(s);
    });
  return mmLoad;
}
/**
 * Replace every .mmd placeholder in the preview with a rendered diagram (loads the library on first use).
 */
export function mermaidPass() {
  const els = [...pv.querySelectorAll('.mmd')];
  if (!els.length) return;
  const th = isDark() ? 'dark' : 'default',
    todo = [];
  els.forEach((el) => {
    const k = th + '|' + el.dataset.code,
      c = mmCache.get(k);
    if (c) el.innerHTML = c;
    else todo.push([el, k]);
  });
  if (!todo.length) return;
  clearTimeout(mmT);
  mmT = setTimeout(async () => {
    let m;
    try {
      m = await mmLib();
      if (m.default && !m.initialize) m = m.default;
    } catch (e) {
      todo.forEach(([el]) => {
        const d = document.createElement('pre');
        d.className = 'mmd-err';
        d.textContent = e.message;
        el.appendChild(d);
      });
      return;
    }
    for (const [el, k] of todo) {
      if (!el.isConnected) continue;
      const id = 'mm' + ++mmN;
      try {
        const r = await mmDraw(m, { theme: th }, id, el.dataset.code);
        mmRemember(k, r.svg);
        if (el.isConnected) el.innerHTML = r.svg;
      } catch (e) {
        const x = document.getElementById('d' + id);
        if (x) x.remove();
        if (el.isConnected) {
          const d = document.createElement('pre');
          d.className = 'mmd-err';
          d.textContent =
            'Diagram error: ' +
            String((e && e.message) || e)
              .split('\n')
              .slice(0, 4)
              .join(' ');
          el.appendChild(d);
        }
      }
    }
  }, 350);
}

/**
 * Draw one diagram and return its SVG text, or null if the library or the diagram fails (the export
 * then keeps the code block). Shares the library and cache with the preview.
 * @param {string} code Mermaid source
 * @param {boolean} dark draw with the dark diagram theme
 * @param {{svgText?: boolean}} [options] svgText: draw labels as SVG text instead of HTML, which
 *   a canvas needs to turn the diagram into a picture
 * @returns {Promise<string|null>}
 */
export async function renderDiagram(code, dark, { svgText = false } = {}) {
  const th = dark ? 'dark' : 'default';
  const key = th + (svgText ? '-text|' : '|') + code;
  const config = { theme: th };
  // A Gantt chart is as wide as the window it is drawn in, which would make tiny text on a page.
  if (svgText)
    Object.assign(config, {
      htmlLabels: false,
      flowchart: { htmlLabels: false },
      gantt: { useWidth: 800 },
    });
  if (mmCache.has(key)) return mmCache.get(key);
  try {
    let m = await mmLib();
    if (m.default && !m.initialize) m = m.default;
    const id = 'mm' + ++mmN;
    try {
      const r = await mmDraw(m, config, id, code);
      mmRemember(key, r.svg);
      return r.svg;
    } catch {
      const leftover = document.getElementById('d' + id); // mermaid leaves an error box behind
      if (leftover) leftover.remove();
      return null;
    }
  } catch {
    return null;
  }
}
