/** --extension: a built-in name or a JSON manifest. No file can run code or allow unsafe HTML. */
import {
  declarativeExtension,
  discordInput,
  jiraInput,
  frontMatter,
  highlight,
  slackBlocks,
  slackInput,
} from '../index.js';
import { CliError } from './options.js';
import { readSource } from './files.js';

const BUILT_IN = {
  highlight,
  'front-matter': frontMatter,
  'slack-blocks': slackBlocks,
  'slack-input': slackInput,
  'discord-input': discordInput,
  'jira-input': jiraInput,
};

export async function loadExtension(value) {
  if (Object.hasOwn(BUILT_IN, value)) return BUILT_IN[value]();
  if (!value.endsWith('.json')) {
    throw new CliError(
      `unknown extension "${value}" (use ${Object.keys(BUILT_IN)} or a .json file)`
    );
  }
  const text = await readSource(value);
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch {
    throw new CliError(`${value} is not valid JSON`);
  }
  return declarativeExtension(manifest);
}
