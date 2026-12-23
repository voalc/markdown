import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROHIBITED_TAGS,
  isProhibitedTag,
  hidesContent,
  unsafeAttributeReason,
} from '../src/js/utils/html-policy.js';

test('the prohibited tags are the ones that run code or load other pages', () => {
  for (const tag of ['script', 'iframe', 'embed', 'object', 'style', 'link', 'meta', 'base']) {
    assert.ok(isProhibitedTag(tag), tag);
    assert.ok(isProhibitedTag(tag.toUpperCase()), tag + ' in capitals');
  }
  for (const tag of [
    'div',
    'span',
    'form',
    'video',
    'custom-tag',
    'details',
    'table',
    'a',
    'img',
  ]) {
    assert.ok(!isProhibitedTag(tag), tag);
  }
  assert.ok(isProhibitedTag('svg:script'), 'a namespaced tag is never safe to pass');
  assert.ok(PROHIBITED_TAGS.size >= 8);
});

test('only the content of script, style and template is code; other tags keep their text', () => {
  assert.ok(hidesContent('script') && hidesContent('STYLE') && hidesContent('template'));
  assert.ok(!hidesContent('iframe') && !hidesContent('object') && !hidesContent('div'));
});

test('event handlers, srcdoc and script addresses are unsafe; everything else passes', () => {
  assert.equal(unsafeAttributeReason('img', 'onerror', 'alert(1)'), 'event-handler');
  assert.equal(unsafeAttributeReason('div', 'OnClick', 'x()'), 'event-handler');
  assert.equal(unsafeAttributeReason('div', 'onmouseover', null), 'event-handler');
  assert.equal(unsafeAttributeReason('iframe', 'srcdoc', '<p>'), 'srcdoc');
  assert.equal(unsafeAttributeReason('a', 'href', 'javascript:alert(1)'), 'unsafe-url');
  assert.equal(unsafeAttributeReason('form', 'action', 'vbscript:x'), 'unsafe-url');
  assert.equal(unsafeAttributeReason('button', 'formaction', 'javascript:x'), 'unsafe-url');
  assert.equal(unsafeAttributeReason('img', 'srcset', 'a.png 1x, javascript:x 2x'), 'unsafe-url');
  for (const [tag, name, value] of [
    ['div', 'style', 'color: red'],
    ['div', 'class', 'a b'],
    ['div', 'id', 'main'],
    ['div', 'data-x', 'javascript:not a url attribute'],
    ['div', 'aria-label', 'Main'],
    ['a', 'target', '_blank'],
    ['a', 'rel', 'noopener'],
    ['td', 'colspan', '2'],
    ['input', 'required', null],
    ['a', 'href', 'https://example.com'],
    ['a', 'href', '#section'],
    ['a', 'href', 'mailto:me@example.com'],
    ['img', 'src', 'data:image/png;base64,AAAA'],
    ['video', 'poster', 'https://x.y/p.png'],
  ]) {
    assert.equal(unsafeAttributeReason(tag, name, value), null, `${tag} ${name}=${value}`);
  }
});

test('addresses hidden with entities, tabs, newlines or capitals are still caught', () => {
  for (const value of [
    '&#106;avascript:alert(1)',
    '&#x6A;avascript:alert(1)',
    'java&#9;script:alert(1)',
    'java&Tab;script:alert(1)',
    'javascript&colon;alert(1)',
    ' \tJaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
  ]) {
    assert.equal(unsafeAttributeReason('a', 'href', value), 'unsafe-url', JSON.stringify(value));
  }
});

test('data: is fine for a picture source but not for a link', () => {
  assert.equal(
    unsafeAttributeReason('a', 'href', 'data:text/html,<script>x</script>'),
    'unsafe-url'
  );
  assert.equal(unsafeAttributeReason('img', 'src', 'data:image/svg+xml;base64,AAAA'), null);
});

test('a style that runs script is unsafe', () => {
  assert.equal(
    unsafeAttributeReason('div', 'style', 'width: expression(alert(1))'),
    'unsafe-style'
  );
  assert.equal(
    unsafeAttributeReason('div', 'style', 'background: url(javascript:x)'),
    'unsafe-style'
  );
});
