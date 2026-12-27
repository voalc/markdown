/** The Output tab's view of a message cut into parts, each with its own Copy button. */
import { $, raw } from './dom.js';
import { copyText } from './clipboard.js';
import { splitMessage } from '../utils/split-message.js';
import { lengthStatus } from '../utils/message-limits.js';

let split = false;

const button = (label, onClick) => {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'lnk';
  element.textContent = label;
  element.onclick = onClick;
  return element;
};

/**
 * Draw the length line and, when asked for, the parts in place of the whole output.
 * @param {string|null} format null hides both
 * @param {string} output
 * @param {() => void} [redraw] leave out to show the length line only, as the preview does
 */
export function showLength(format, output, redraw) {
  const line = $('lim');
  const list = $('parts');
  const status = format && lengthStatus(format, output);
  line.hidden = !status;
  list.hidden = true;
  list.textContent = '';
  if (!status) return;
  line.textContent = status.text + ' ';
  line.dataset.level = status.level;
  // Block Kit is JSON, which cannot be cut into messages as text can.
  if (status.level === 'ok' || !redraw || format === 'slack-blocks') return;
  const toggle = () => {
    split = !split;
    redraw();
  };
  line.append(button(split ? 'Show whole message' : 'Split into parts', toggle));
  if (!split) return;

  const numbered = document.createElement('label');
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'partNumbers';
  box.checked = list.dataset.numbered === 'true';
  box.onchange = () => {
    list.dataset.numbered = box.checked;
    redraw();
  };
  numbered.append(box, ' Number the parts');
  line.append(' · ', numbered);

  const parts = splitMessage(output, format, { number: box.checked });
  parts.forEach((part, i) => {
    const head = document.createElement('div');
    head.className = 'part-h';
    const name = document.createElement('span');
    name.textContent = `Part ${i + 1} of ${parts.length}: ${lengthStatus(format, part).text}`;
    head.append(
      name,
      button('Copy', () => copyText(part, `part ${i + 1}`))
    );
    const body = document.createElement('pre');
    body.textContent = part;
    list.append(head, body);
  });
  raw.hidden = true;
  list.hidden = false;
}
