// Export themes: every theme must be complete and readable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, getTheme, defaultThemeId } from '../src/js/compilers/themes.js';

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}
/** WCAG contrast ratio between two colours (1 = identical, 21 = black on white). */
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test('theme ids are unique and every theme has all the colours', () => {
  assert.ok(THEMES.length >= 5);
  assert.equal(new Set(THEMES.map((theme) => theme.id)).size, THEMES.length);
  for (const theme of THEMES) {
    for (const key of ['bg', 'text', 'muted', 'border', 'accent', 'code']) {
      assert.match(theme.colors[key], /^#[0-9a-f]{6}$/i, `${theme.id}.${key}`);
    }
    assert.ok(theme.name && theme.font && theme.size && theme.width, theme.id);
  }
});

test('text, headings, muted text and links are readable on every theme', () => {
  for (const { id, colors: c } of THEMES) {
    const on = (colour, bg) => contrast(colour, bg);
    assert.ok(on(c.text, c.bg) >= 7, `${id}: text on page`);
    assert.ok(on(c.heading || c.text, c.bg) >= 7, `${id}: headings on page`);
    assert.ok(on(c.muted, c.bg) >= 4.5, `${id}: muted text on page`);
    assert.ok(on(c.accent, c.bg) >= 4.5, `${id}: links on page`);
    // Code blocks, table headers and alerts sit on the "code" colour.
    assert.ok(on(c.text, c.code) >= 7, `${id}: text on code background`);
  }
});

test("every alert colour is readable on the theme's code background", () => {
  for (const { id, colors, alerts } of THEMES) {
    assert.deepEqual(
      Object.keys(alerts).sort(),
      ['caution', 'important', 'note', 'tip', 'warning'],
      id
    );
    for (const [kind, colour] of Object.entries(alerts)) {
      assert.ok(contrast(colour, colors.code) >= 4.5, `${id}: ${kind} ${colour} on ${colors.code}`);
    }
  }
});

test('the dark flag matches the actual background', () => {
  for (const { id, dark, colors } of THEMES) {
    assert.equal(luminance(colors.bg) < 0.2, dark, id);
  }
});

test('getTheme falls back to the first theme; defaults follow the app look', () => {
  assert.equal(getTheme('sepia').id, 'sepia');
  assert.equal(getTheme('nope'), THEMES[0]);
  assert.equal(getTheme(undefined), THEMES[0]);
  assert.equal(getTheme(defaultThemeId(false)).dark, false);
  assert.equal(getTheme(defaultThemeId(true)).dark, true);
});
