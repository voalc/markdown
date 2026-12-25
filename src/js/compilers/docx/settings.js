/**
 * settings.xml. Only the compatibility mode: a file that does not name one opens in Word as an
 * old document ("Compatibility Mode"), where tables are also placed differently.
 */

import { XML_HEADER } from './xml.js';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** 15 is Word 2013 and every version since. */
export const SETTINGS_XML =
  `${XML_HEADER}<w:settings xmlns:w="${W}"><w:compat>` +
  '<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>' +
  '</w:compat></w:settings>';
