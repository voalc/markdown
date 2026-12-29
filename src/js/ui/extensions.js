/**
 * The Extensions dialog. Built-in extensions switch on directly. A repository extension asks
 * first, showing the address it will be downloaded from. Choices, and the downloaded files,
 * are kept in this browser; a saved file is checked against its checksum again on every load.
 */
import { $ } from './dom.js';
import { state } from './state.js';
import { toast } from './clipboard.js';
import { openMenu } from './menus.js';
import { syncView } from './preview.js';
import { showDialects } from './toolbar.js';
import { setExtensions, dialects } from './pipeline.js';
import { frontMatter } from '../extensions/front-matter.js';
import { slackBlocks } from '../extensions/slack-blocks.js';
import { highlight } from '../extensions/highlight.js';
import { slackInput } from '../extensions/slack-input.js';
import { discordInput } from '../extensions/discord-input.js';
import { jiraInput } from '../extensions/jira-input.js';
import { APPROVED } from '../extensions/approved.js';
import { manifestUrl, verifyManifest, downloadManifest } from '../extensions/remote.js';

const STORE = 'ms-extensions';

const BUILT_IN = [
  {
    id: 'slackInput',
    title: 'Read Slack mrkdwn',
    about: 'Treats your text as Slack: *bold*, <url|link>',
    make: slackInput,
  },
  {
    id: 'discordInput',
    title: 'Read Discord messages',
    about: 'Underline, -# small text and mentions',
    make: discordInput,
  },
  {
    id: 'jiraInput',
    title: 'Read Jira markup',
    about: 'h1. headings, *bold*, [label|url], {code}',
    make: jiraInput,
  },
  { id: 'highlight', title: 'Highlighted text', about: '==text== is highlighted', make: highlight },
  {
    id: 'frontMatter',
    title: 'Front matter',
    about: 'Hides the --- settings block at the top',
    make: frontMatter,
  },
  {
    id: 'slackBlocks',
    title: 'Slack Block Kit',
    about: 'Adds a JSON output for the Slack API',
    make: slackBlocks,
  },
];

const active = new Map(); // id -> extension
let saved = {}; // id -> true (built in) or the downloaded manifest text

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify(saved));
  } catch {
    // Storage is full or blocked: the choice lasts until the page is closed.
  }
}

function apply() {
  state.raw = [...active.values()].some((extension) => extension.reads);
  // Rich-text conversion would escape the signs the extension reads, so only plain paste is left.
  document.querySelector('[data-f="paste"]').hidden = state.raw;
  setExtensions([...active.values()]);
  showDialects(dialects());
  syncView();
}

function turnOff(id) {
  active.delete(id);
  delete saved[id];
  save();
  apply();
}

const titleOf = (id) => BUILT_IN.find((item) => item.id === id)?.title ?? id;

/** Two Read extensions would read the same signs differently, so switching one on ends the other. */
function turnOffOtherReaders(id) {
  for (const [other, extension] of active) {
    if (other === id || !extension.reads) continue;
    active.delete(other);
    delete saved[other];
    const box = document.querySelector(`[data-ext="${other}"]`);
    if (box) box.checked = false;
    toast(`${titleOf(other)} turned off. Only one Read extension works at a time.`);
  }
}

function turnOn(id, extension, value) {
  if (extension.reads) turnOffOtherReaders(id);
  active.set(id, extension);
  saved[id] = value;
  save();
  apply();
}

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function row({ id, title, about }, onChange) {
  const label = el('label', '', 'mi pl');
  const words = el('span', '', 't');
  words.append(el('b', title), el('small', about));
  const box = el('input', '', 'tg');
  box.type = 'checkbox';
  box.checked = active.has(id);
  box.dataset.ext = id;
  box.onchange = () => onChange(box);
  label.append(words, box);
  return label;
}

/** Show where the file comes from, and download it only if the user agrees. */
function askToDownload(entry, box) {
  box.checked = false;
  const label = box.closest('label');
  // A second press takes the question back instead of asking it twice.
  const open = label.nextElementSibling;
  if (open?.classList.contains('ext-ask')) {
    open.remove();
    return;
  }
  const ask = el('div', '', 'ext-ask');
  const yes = el('button', 'Download and turn on', 'btn pri');
  yes.onclick = async () => {
    yes.disabled = true;
    try {
      const { text, extension } = await downloadManifest(entry);
      if (!ask.isConnected) return; // taken back while it was downloading
      turnOn(entry.id, extension, text);
      box.checked = true;
      ask.remove();
    } catch (error) {
      toast(`Could not add ${entry.title}: ${error.message}`, true);
      yes.disabled = false;
    }
  };
  ask.append(
    el(
      'p',
      `Download ${manifestUrl(entry)}? That site will see your IP address. Your drafts are not sent.`
    ),
    yes
  );
  label.after(ask);
}

function draw() {
  const builtIn = BUILT_IN.map((item) =>
    row(item, (box) => (box.checked ? turnOn(item.id, item.make(), true) : turnOff(item.id)))
  );
  const remote = APPROVED.map((entry) =>
    row({ ...entry, about: `${entry.about} (version ${entry.version})` }, (box) =>
      box.checked ? askToDownload(entry, box) : turnOff(entry.id)
    )
  );
  if (!remote.length) remote.push(el('p', 'No repository extensions have been approved yet.'));
  $('extList').replaceChildren(...builtIn, ...remote);
}

export function openExtensions() {
  draw();
  openMenu('mExt');
}

/** Switch on what was on last time. */
export async function initExtensions() {
  try {
    saved = JSON.parse(localStorage.getItem(STORE)) || {};
  } catch {
    saved = {};
  }
  for (const item of BUILT_IN) {
    if (saved[item.id] !== true) continue;
    const extension = item.make();
    // An earlier version allowed several Read extensions at once: keep the first.
    if (extension.reads && [...active.values()].some((other) => other.reads)) delete saved[item.id];
    else active.set(item.id, extension);
  }
  for (const entry of APPROVED) {
    if (typeof saved[entry.id] !== 'string') continue;
    try {
      active.set(entry.id, await verifyManifest(entry, saved[entry.id]));
    } catch {
      delete saved[entry.id]; // the approved version changed: the user is asked again
      save();
      toast(`${entry.title} has a new version. Turn it on again in Extensions.`, true);
    }
  }
  if (active.size) apply();
}
