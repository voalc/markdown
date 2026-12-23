/** Where the text comes from and where the result goes. */
import { readFile, writeFile } from 'node:fs/promises';
import { CliError } from './options.js';

const REASONS = {
  ENOENT: 'no such file or directory',
  EISDIR: 'it is a directory',
  EACCES: 'permission denied',
};

const failed = (action, path, error) =>
  new CliError(`cannot ${action} ${path}: ${REASONS[error.code] ?? error.message}`);

/** The whole input as text. `file` undefined means stdin. */
export async function readSource(file) {
  if (file === undefined) {
    // Read as a stream: reading descriptor 0 directly can fail with EAGAIN on a pipe.
    let text = '';
    for await (const chunk of process.stdin.setEncoding('utf8')) text += chunk;
    return text;
  }
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    throw failed('read', file, error);
  }
}

/** Write the result. `file` undefined means stdout. */
export async function writeResult(file, text) {
  if (file === undefined) {
    process.stdout.write(text);
    return;
  }
  try {
    await writeFile(file, text);
  } catch (error) {
    throw failed('write', file, error);
  }
}
