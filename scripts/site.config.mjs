/**
 * Where the app and its guides are published. This is the one place to change when the domain
 * moves; the build fills it into the canonical link, social tags, sitemap and guide pages.
 *
 * Forks: build with your own address, for example  SITE_URL=https://example.com npm run build
 */
export const SITE_URL = (process.env.SITE_URL || 'https://markdown.voalc.com').replace(/\/+$/, '');
/** The export themes (src/js/compilers/themes.js) the guides wear, by the reader's setting. */
export const GUIDE_THEMES = { light: 'premium', dark: 'midnight' };
export const ORG = process.env.ORG || 'Voalc';
