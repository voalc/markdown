/**
 * numbering.xml. Word keeps bullets and numbers apart from the text: a paragraph points at a
 * list instance (`w:num`) and a level, and the instance points at a shared definition
 * (`w:abstractNum`). Each Markdown list gets its own instance, so numbering restarts.
 */

import { XML_HEADER } from './xml.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Word has nine list levels; deeper lists stay at the last one. */
export const LEVELS = 9;
export const INDENT_STEP = 720;
export const HANGING = 360;

const BULLETS = ['•', '○', '▪'];
const BULLET_ID = 0;
const DECIMAL_ID = 1;

function level(index, format, text) {
  return (
    `<w:lvl w:ilvl="${index}"><w:start w:val="1"/><w:numFmt w:val="${format}"/>` +
    `<w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
    `<w:pPr><w:ind w:left="${INDENT_STEP * (index + 1)}" w:hanging="${HANGING}"/></w:pPr></w:lvl>`
  );
}

function definition(id, levelFor) {
  const levels = Array.from({ length: LEVELS }, (_, index) => levelFor(index)).join('');
  return `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`;
}

export function createNumbering() {
  const lists = [];
  return {
    /**
     * @param {{ordered: boolean, start?: number, level: number}} list
     * @returns {number} the numId its paragraphs use
     */
    add({ ordered, start = 1, level }) {
      lists.push({ ordered, start, level });
      return lists.length;
    },
    /** @returns {string|undefined} numbering.xml, or nothing when the document has no list */
    toXml() {
      if (!lists.length) return undefined;
      const definitions =
        definition(BULLET_ID, (i) => level(i, 'bullet', BULLETS[i % BULLETS.length])) +
        definition(DECIMAL_ID, (i) => level(i, 'decimal', `%${i + 1}.`));
      const instances = lists.map((list, index) => {
        const abstract = list.ordered ? DECIMAL_ID : BULLET_ID;
        const override = list.ordered
          ? `<w:lvlOverride w:ilvl="${list.level}"><w:startOverride w:val="${list.start}"/></w:lvlOverride>`
          : '';
        return `<w:num w:numId="${index + 1}"><w:abstractNumId w:val="${abstract}"/>${override}</w:num>`;
      });
      return `${XML_HEADER}<w:numbering xmlns:w="${W}">${definitions}${instances.join('')}</w:numbering>`;
    },
  };
}
