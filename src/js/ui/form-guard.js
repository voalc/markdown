/**
 * A `<form>` written in a document can send what is typed into it to another site. The website
 * stops each submit, says where the data would go, and sends it only if the person says so.
 * The form still works: it is sent to a new tab, so the editor and its drafts stay open.
 */

import { $, pv, rt } from './dom.js';
import { openMenu, closeMenu } from './menus.js';
import { PREFIX } from '../compilers/user-content.js';

let pending = null; // what would be sent, captured when the person pressed the form's button

const unprefix = (name) => (name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name);

/** Where the data would go, in words. */
function describe(url) {
  if (url.protocol === 'mailto:') return `by email to ${url.pathname}`;
  if (url.origin === location.origin) return 'to this website’s address';
  return `to another site: ${url.host || url.href}`;
}

/** Read attributes, not properties: a field named "action" or "method" replaces the property. */
function capture(form, submitter) {
  const read = (name) =>
    (submitter && submitter.getAttribute('form' + name)) ||
    form.getAttribute(name === 'action' ? 'action' : name) ||
    '';
  return {
    url: new URL(read('action') || location.href, location.href),
    method: read('method').toLowerCase(),
    enctype: read('enctype'),
    entries: [...new FormData(form, submitter)].map(([name, value]) => [unprefix(name), value]),
  };
}

/** Send the captured data from a form of our own, so a redrawn preview cannot lose it. */
function send({ url, method, enctype, entries }) {
  const form = document.createElement('form');
  form.hidden = true;
  const attributes = { action: url.href, method: method || 'get', target: '_blank' };
  if (enctype) attributes.enctype = enctype;
  attributes.rel = 'noopener noreferrer';
  Object.entries(attributes).forEach(([name, value]) => form.setAttribute(name, value));
  for (const [name, value] of entries) {
    const input = document.createElement('input');
    input.name = name;
    if (typeof value === 'string') {
      input.type = 'hidden';
      input.value = value;
    } else {
      input.type = 'file';
      const files = new DataTransfer();
      files.items.add(value);
      input.files = files.files;
    }
    form.append(input);
  }
  document.body.append(form);
  HTMLFormElement.prototype.submit.call(form); // a field named "submit" would hide form.submit
  form.remove();
}

function onSubmit(event) {
  const { target: form, submitter } = event;
  const method =
    (submitter && submitter.getAttribute('formmethod')) || form.getAttribute('method') || '';
  if (method.toLowerCase() === 'dialog') return; // closes a <dialog>; nothing is sent
  event.preventDefault();
  pending = capture(form, submitter);
  $('fmWhere').textContent = describe(pending.url);
  openMenu('mForm');
}

export function initFormGuard() {
  pv.addEventListener('submit', onSubmit);
  rt.addEventListener('submit', onSubmit);
  $('fmNo').onclick = () => {
    pending = null;
    closeMenu();
  };
  $('fmOk').onclick = () => {
    const data = pending;
    pending = null;
    closeMenu();
    if (data) send(data);
  };
}
