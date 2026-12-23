/**
 * Maintain the website's approved extensions (src/js/extensions/approved.js).
 *
 *   npm run extension -- validate <extension.json>
 *   npm run extension -- pin <owner/repo> <commit> [--host github|gitlab] [--file f] [--write]
 *   npm run extension -- verify
 *
 * `pin` adds an entry or moves one to a new commit. Without --write it only shows what it found.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { declarativeExtension } from '../src/js/extensions/declarative.js';
import { manifestUrl, verifyManifest, downloadManifest } from '../src/js/extensions/remote.js';

const REGISTRY = new URL('../src/js/extensions/approved.js', import.meta.url);

/**
 * Download one commit's manifest, check it, and build its registry entry.
 * @returns {Promise<{entry: object, text: string}>}
 */
export async function pin(registry, { id, commit, host, file }, fetcher = fetch) {
  const old = registry.find((entry) => entry.id === id);
  const where = {
    id,
    host: host ?? old?.host ?? 'github',
    commit,
    file: file ?? old?.file ?? 'extension.json',
  };
  // The checksum is what we are about to find out, so a placeholder passes the address check.
  const url = manifestUrl({ ...where, sha256: '0'.repeat(64) });
  const response = await fetcher(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`the download failed (${response.status}): ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const text = bytes.toString('utf8');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await verifyManifest({ sha256 }, text); // size, encoding and rules, as the website checks them
  const { title = id, about = '', version = '' } = JSON.parse(text);
  return { entry: { ...where, sha256, version, title, about }, text };
}

/** The registry file's new source: its comment is kept, its list replaced. */
export function writeRegistry(source, entries) {
  const start = source.indexOf('export const APPROVED');
  if (start < 0) throw new Error('APPROVED was not found in the registry');
  const list = JSON.stringify(entries, null, 2);
  return `${source.slice(0, start)}export const APPROVED = Object.freeze(${list});\n`;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { host: { type: 'string' }, file: { type: 'string' }, write: { type: 'boolean' } },
  });
  const [command, first, commit] = positionals;
  const { APPROVED } = await import(REGISTRY);

  if (command === 'validate' && first) {
    const { notes } = declarativeExtension(JSON.parse(await readFile(first, 'utf8')));
    console.log('The manifest is valid.');
    for (const { label, fallbacks } of notes)
      for (const [flavor, { level, fallback }] of Object.entries(fallbacks))
        console.warn(`warning: ${label} is ${level} in ${flavor}: ${fallback}`);
  } else if (command === 'verify') {
    for (const entry of APPROVED) {
      await downloadManifest(entry);
      console.log(`ok ${entry.id} ${entry.commit}`);
    }
    console.log(`${APPROVED.length} approved extension(s) checked.`);
  } else if (command === 'pin' && first && commit) {
    const old = APPROVED.find((entry) => entry.id === first);
    const { entry, text } = await pin(APPROVED, { id: first, commit, ...values });
    console.log(text);
    console.log(old ? `Now pinned: ${old.version} ${old.commit}` : 'This is a new entry.');
    console.log(`New pin:    ${entry.version} ${entry.commit}\nsha256:     ${entry.sha256}`);
    if (old && old.sha256 !== entry.sha256 && old.version === entry.version)
      console.warn('Warning: the rules file changed but its version did not.');
    if (!values.write) return console.log('Nothing written. Review it, then add --write.');
    const entries = old ? APPROVED.map((e) => (e === old ? entry : e)) : [...APPROVED, entry];
    const path = fileURLToPath(REGISTRY);
    const prettier = await import('prettier');
    const config = await prettier.resolveConfig(path);
    const source = writeRegistry(await readFile(path, 'utf8'), entries);
    await writeFile(path, await prettier.format(source, { ...config, filepath: path }));
    console.log('Written. Run `npm run check`, commit and deploy.');
  } else {
    throw new Error('usage: validate <file> | pin <owner/repo> <commit> [--write] | verify');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
