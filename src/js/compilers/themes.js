/**
 * Looks for exported documents (HTML and PDF). Pure data: compilers/document.js turns a theme into
 * CSS, and the Export dialog builds its picker from this list.
 *
 * To add a theme, add an entry to THEMES. Keep text on background at 7:1 or better and the muted and
 * link colours at 4.5:1 or better (test/themes.test.js checks all of them).
 *
 *   id        short name used in code
 *   name      label in the picker
 *   dark      true for a dark background (sets color-scheme and the Mermaid diagram theme)
 *   font      font stack for the text
 *   size      base font size
 *   width     widest the text column gets on screen (print uses the whole page)
 *   rules     draw a line under h1 and h2 (default true)
 *   css       extra CSS for this theme only (HTML and PDF; DOCX does not read it)
 *   colors    bg page background, text body text, heading headings (default: text),
 *             muted quotes and small print, border lines, accent links, code code backgrounds
 *   alerts    colour of each alert kind (> [!NOTE], tip, important, warning, caution); it is the
 *             label and the bar, drawn on the "code" colour
 */

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Iowan Old Style', 'Times New Roman', 'Noto Serif', serif";
export const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

const BOOK = "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif";

/** Premium's finish: a short bronze bar under the title and tables ruled like a printed report. */
const PREMIUM_CSS = `
h1,h2,h3{font-weight:600;letter-spacing:-.01em;text-wrap:balance}
h1{font-size:2.4em;line-height:1.15}
h1::after{content:"";display:block;width:56px;height:3px;margin-top:.45em;background:#a8842f}
h2{padding-bottom:.35em;border-bottom:1px solid var(--border)}
th,td{border-width:0 0 1px;padding:10px 14px;text-align:left}
th{background:none;border-bottom:2px solid var(--heading)}
th[align=center],td[align=center]{text-align:center}
th[align=right],td[align=right]{text-align:right}
blockquote{border-left:2px solid #a8842f;font-style:italic}
hr{width:96px;margin:2.5em auto;border-top:2px solid #a8842f}
@media screen and (max-width:600px){h1{font-size:1.9em}th,td{padding:8px 10px}}
`;

/** Alert colours that stay readable on a light page. */
const LIGHT_ALERTS = {
  note: '#0860ca',
  tip: '#17692f',
  important: '#7340d3',
  warning: '#8a5a00',
  caution: '#cf222e',
};
/** Alert colours that stay readable on a dark page. */
const DARK_ALERTS = {
  note: '#4493f8',
  tip: '#3fb950',
  important: '#ab7df8',
  warning: '#d29922',
  caution: '#f85149',
};
/** Alert colours for the warm Sepia page, a little deeper than the light set. */
const SEPIA_ALERTS = {
  note: '#0a5bb8',
  tip: '#17692f',
  important: '#6f3fc4',
  warning: '#7a4d00',
  caution: '#b3202a',
};

/** @type {{id: string, name: string, dark: boolean, font: string, size: string, width: string, rules?: boolean, css?: string, colors: Record<string, string>, alerts: Record<string, string>}[]} */
export const THEMES = [
  {
    id: 'github',
    name: 'GitHub',
    dark: false,
    font: SANS,
    size: '16px',
    width: '820px',
    colors: {
      bg: '#ffffff',
      text: '#1f2328',
      muted: '#59636e',
      border: '#d1d9e0',
      accent: '#0969da',
      code: '#f6f8fa',
    },
    alerts: LIGHT_ALERTS,
  },
  {
    id: 'github-dark',
    name: 'GitHub Dark',
    dark: true,
    font: SANS,
    size: '16px',
    width: '820px',
    colors: {
      bg: '#0d1117',
      text: '#e6edf3',
      muted: '#9198a1',
      border: '#3d444d',
      accent: '#4493f8',
      code: '#151b23',
    },
    alerts: DARK_ALERTS,
  },
  {
    id: 'paper',
    name: 'Paper',
    dark: false,
    font: SERIF,
    size: '17px',
    width: '700px',
    rules: false,
    colors: {
      bg: '#ffffff',
      text: '#1a1a1a',
      muted: '#5c5c5c',
      border: '#d9d9d9',
      accent: '#1a4fa0',
      code: '#f3f3f1',
    },
    alerts: LIGHT_ALERTS,
  },
  {
    id: 'sepia',
    name: 'Sepia',
    dark: false,
    font: SERIF,
    size: '17px',
    width: '720px',
    rules: false,
    colors: {
      bg: '#f4ecd8',
      text: '#3b2d1c',
      heading: '#2b1f12',
      muted: '#6e5e47',
      border: '#d9c9a6',
      accent: '#8a4210',
      code: '#ebdfc2',
    },
    alerts: SEPIA_ALERTS,
  },
  {
    id: 'midnight',
    name: 'Midnight',
    dark: true,
    font: SANS,
    size: '16px',
    width: '780px',
    colors: {
      bg: '#0b1020',
      text: '#d6def5',
      heading: '#eef2ff',
      muted: '#8b97b8',
      border: '#26304d',
      accent: '#7aa2f7',
      code: '#131a33',
    },
    alerts: DARK_ALERTS,
  },
  {
    id: 'premium',
    name: 'Premium',
    dark: false,
    font: BOOK,
    size: '17px',
    width: '720px',
    rules: false,
    css: PREMIUM_CSS,
    colors: {
      bg: '#fdfdfc',
      text: '#222a38',
      heading: '#14213d',
      muted: '#56606f',
      border: '#e2e0d8',
      accent: '#765812',
      code: '#f5f4f0',
    },
    alerts: LIGHT_ALERTS,
  },
  {
    id: 'mono',
    name: 'Mono',
    dark: false,
    font: MONO,
    size: '14px',
    width: '860px',
    rules: false,
    colors: {
      bg: '#fbfbf9',
      text: '#222222',
      muted: '#666666',
      border: '#cccccc',
      accent: '#b3420a',
      code: '#efefea',
    },
    alerts: LIGHT_ALERTS,
  },
];

/** The theme with this id (the first one if the id is unknown). */
export const getTheme = (id) => THEMES.find((theme) => theme.id === id) || THEMES[0];

/** The theme that matches the app's own light or dark look, used until the user picks one. */
export const defaultThemeId = (appIsDark) => (appIsDark ? 'github-dark' : 'github');
