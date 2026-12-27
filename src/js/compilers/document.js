/**
 * Standalone HTML document compiler: AST -> a complete page (<!doctype html> ... </html>) in one of
 * the themes from themes.js. One file with the CSS inlined and no network requests, so it can be
 * emailed, archived or printed to PDF. Pure functions with no DOM, so tests run in Node.
 */

import { blocksToHtml, escapeHtml } from './html.js';
import { blocksOf } from './ast.js';
import { getTheme, MONO } from './themes.js';
import { documentTitle } from '../utils/file-names.js';

/**
 * The page's only script, added only when the page has a spoiler or a folded section:
 * clicking a spoiler reveals it (as in the preview), and folded sections open while the page is
 * printed, so pressing Ctrl+P on the downloaded file does not lose their text.
 */
const PAGE_SCRIPT =
  '<script>' +
  "document.addEventListener('click',function(e){" +
  "var s=e.target.closest&&e.target.closest('.spoiler');if(s)s.classList.toggle('on')});" +
  'var folded=[];' +
  "addEventListener('beforeprint',function(){" +
  "folded=[].filter.call(document.querySelectorAll('details'),function(d){return!d.open});" +
  'folded.forEach(function(d){d.open=true})});' +
  "addEventListener('afterprint',function(){folded.forEach(function(d){d.open=false})})" +
  '</script>';

/** A theme's colours as variables on :root, which is all that differs between light and dark. */
export function themeVars(theme) {
  const c = theme.colors;
  return `:root{color-scheme:${theme.dark ? 'dark' : 'light'};--bg:${c.bg};--text:${c.text};--heading:${c.heading || c.text};--muted:${c.muted};--border:${c.border};--accent:${c.accent};--code:${c.code}}`;
}

/**
 * CSS for one theme. Colours are variables on :root, so a theme is only a different set of values.
 * The one exception is @page: it cannot see :root variables, and without its own background the
 * browser paints the page margins in its default colour (a grey frame around dark themes).
 */
export function themeCss(theme) {
  const c = theme.colors;
  const rules = theme.rules !== false;
  return `
${themeVars(theme)}
*{box-sizing:border-box}
html{background:var(--bg);-webkit-text-size-adjust:100%}
body{margin:0;padding:clamp(20px,6vw,48px) max(clamp(18px,5vw,24px),env(safe-area-inset-right)) max(clamp(48px,10vw,72px),env(safe-area-inset-bottom)) max(clamp(18px,5vw,24px),env(safe-area-inset-left));background:var(--bg);color:var(--text);font:${theme.size}/1.65 ${theme.font};overflow-wrap:break-word}
article{max-width:${theme.width};margin:0 auto}
h1,h2,h3,h4,h5,h6{color:var(--heading);line-height:1.25;margin:1.6em 0 .6em}
article>:first-child{margin-top:0}
h1{font-size:2em}h2{font-size:1.5em}h3{font-size:1.25em}h4{font-size:1em}h5{font-size:.9em}h6{font-size:.9em;color:var(--muted)}
${rules ? 'h1,h2{padding-bottom:.3em;border-bottom:1px solid var(--border)}' : ''}
p,ul,ol,pre,blockquote,table,details,.alert,.mmd{margin:0 0 1em}
ul,ol{padding-left:2em}
li+li{margin-top:.25em}
li>input[type=checkbox]{margin:0 .5em 0 -1.4em}
a{color:var(--accent);text-underline-offset:.15em}
code,kbd{font-family:${MONO};font-size:.88em}
code{background:var(--code);padding:.15em .4em;border-radius:5px}
pre{background:var(--code);border:1px solid var(--border);border-radius:8px;padding:14px 16px;overflow:auto;line-height:1.5}
pre code{background:none;padding:0;border-radius:0;font-size:.85em}
kbd{background:var(--code);border:1px solid var(--border);border-bottom-width:2px;border-radius:5px;padding:.1em .4em}
mark{background:#ffe066;color:#1f1f1f;padding:0 .2em;border-radius:2px}
blockquote{border-left:4px solid var(--border);color:var(--muted);padding:0 1em;margin-left:0;margin-right:0}
blockquote>:last-child{margin-bottom:0}
table{border-collapse:collapse;display:block;max-width:100%;overflow:auto}
th,td{border:1px solid var(--border);padding:6px 12px}
th{background:var(--code)}
img,video,canvas,svg,iframe{max-width:100%}
img,video{height:auto}
audio{width:100%}
hr{border:0;border-top:1px solid var(--border);margin:2em 0}
.alert{border-left:4px solid var(--accent);background:var(--code);padding:4px 16px;border-radius:0 8px 8px 0}
.alert>p:first-child{font-weight:700;margin:.4em 0}
details{border:1px solid var(--border);border-radius:8px;padding:6px 14px}
summary{cursor:pointer;font-weight:600}
.spoiler{background:var(--text);color:transparent;border-radius:3px;padding:0 3px;cursor:pointer}
.spoiler.on{background:var(--code);color:inherit}
.mmd{text-align:center;overflow:auto}
.mmd svg{max-width:100%;height:auto}
@media screen and (max-width:600px){
body{line-height:1.6}
h1{font-size:1.65em}h2{font-size:1.35em}h3{font-size:1.15em}
h1,h2,h3,h4,h5,h6{margin-top:1.4em}
ul,ol{padding-left:1.5em}
blockquote{padding:0 0 0 .8em}
pre{padding:12px}
th,td{padding:6px 10px}
summary{padding:6px 0}
}
${theme.css || ''}
@page{margin:18mm 16mm;background:${c.bg}}
@media print{
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{padding:0}
article{max-width:none}
h1,h2,h3,h4,h5,h6{break-after:avoid}
pre,blockquote,.alert,.mmd,img,details,tr{break-inside:avoid}
pre{white-space:pre-wrap;overflow:visible}
table{display:table}
thead{display:table-header-group}
.spoiler{background:var(--code);color:inherit}
}`.replace(/\n{2,}/g, '\n');
}

/** Every Mermaid diagram source in the document, so the caller can draw them before exporting. */
export function findMermaidCodes(blocks, found = new Set()) {
  for (const block of blocksOf(blocks)) {
    if (block.t === 'code' && block.lang === 'mermaid') found.add(block.v);
    if (block.c) findMermaidCodes(block.c, found); // quote, alert, details, list (its items hold blocks)
  }
  return [...found];
}

/**
 * Compile blocks to a complete HTML page.
 * @param {object[]} ast
 * @param {{theme?: string, title?: string, forPrint?: boolean, diagrams?: Map<string, string>}} [options]
 *   theme = id from themes.js; title = page title (default: the first heading);
 *   forPrint = no script, spoilers shown and folded sections opened, because paper cannot click;
 *   diagrams = ready-made SVG by Mermaid source
 * @returns {string}
 */
export function toHtmlDocument(ast, options = {}) {
  const theme = getTheme(options.theme);
  let body = blocksToHtml(ast, {
    nomm: 1,
    diagrams: options.diagrams,
    alertColors: theme.alerts,
    allowUnsafe: options.allowUnsafe,
  });
  if (options.forPrint) body = body.replace(/<details>/g, '<details open>');
  const title = options.title || documentTitle(ast) || 'Document';
  const needsScript = body.includes('class="spoiler"') || body.includes('<details');
  const script = !options.forPrint && needsScript ? PAGE_SCRIPT : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="${theme.dark ? 'dark' : 'light'}">
<title>${escapeHtml(title)}</title>
<style>${themeCss(theme)}</style>
</head>
<body>
<article>
${body}
</article>
${script}
</body>
</html>
`;
}
