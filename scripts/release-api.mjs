/**
 * Number and prepare a release of the library. Run by the "Publish library to npm" workflow, which
 * is started by hand.
 *
 *   npm run build:api && node scripts/release-api.mjs
 *
 * It packs api/ and the latest version on npm, and compares the files. When they differ it writes
 * the new version into both package.json files and package-lock.json, and dates the [Unreleased]
 * notes in CHANGELOG.md (build again afterwards, so the bundle's banner carries the version).
 * BUMP=minor or BUMP=major raises more than the patch number. The answer is printed, and added to
 * $GITHUB_OUTPUT in a workflow.
 */
import { execFileSync } from 'node:child_process';
import { appendFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'api');

/** "1.2.3" -> [1, 2, 3]. Pre-release versions are not supported. */
function parseVersion(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) throw new Error(`expected a version like 1.2.3, got "${version}"`);
  return match.slice(1).map(Number);
}

/**
 * The version to publish: npm's latest raised by `bump`, or the repository's when that is higher
 * (someone set it by hand, to start a new series).
 */
export function nextVersion(local, published, bump = 'patch') {
  const mine = parseVersion(local);
  if (published === null) return local;
  const [major, minor, patch] = parseVersion(published);
  const raised = {
    major: [major + 1, 0, 0],
    minor: [major, minor + 1, 0],
    patch: [major, minor, patch + 1],
  }[bump];
  if (!raised) throw new Error(`expected patch, minor or major, got "${bump}"`);
  const first = mine.findIndex((part, i) => part !== raised[i]);
  return first >= 0 && mine[first] > raised[first] ? local : raised.join('.');
}

/** Move the [Unreleased] notes under a heading for this version. Nothing to move, nothing changes. */
export function stampChangelog(text, version, date) {
  const heading = '## [Unreleased]\n';
  const rest = text.split(heading)[1];
  if (rest === undefined || !rest.split('\n## [')[0].trim()) return text;
  if (text.includes(`## [${version}]`)) return text;
  return text.replace(heading, `${heading}\n## [${version}] - ${date}\n`);
}

/** Write the version everywhere the repository records it. */
async function stamp(version) {
  const edit = async (file, change) => {
    const full = path.join(root, file);
    await writeFile(full, change(await readFile(full, 'utf8')));
  };
  const json = (change) => (text) => {
    const data = JSON.parse(text);
    change(data);
    return JSON.stringify(data, null, 2) + '\n';
  };
  for (const file of ['package.json', 'api/package.json']) {
    await edit(
      file,
      json((data) => (data.version = version))
    );
  }
  await edit(
    'package-lock.json',
    json((data) => (data.version = data.packages[''].version = version))
  );
  const today = new Date().toISOString().slice(0, 10);
  await edit('CHANGELOG.md', (text) => stampChangelog(text, version, today));
}

/** Take the version number out of a file, so that alone never counts as a change. */
export function withoutVersion(file, content) {
  if (file === 'package.json') {
    return JSON.stringify({ ...JSON.parse(content), version: undefined });
  }
  return content.replace(/^(\/\*! \S+) v\d+\.\d+\.\d+/, '$1');
}

/** True when two packages (Map of file name -> text) differ in more than their version. */
export function packagesDiffer(a, b) {
  if (a.size !== b.size) return true;
  return [...a].some(
    ([file, content]) =>
      !b.has(file) || withoutVersion(file, content) !== withoutVersion(file, b.get(file))
  );
}

/** `npm pack` a directory or a published spec, and read every file in the tarball. */
async function packedFiles(spec) {
  const dir = await mkdtemp(path.join(tmpdir(), 'release-api-'));
  try {
    execFileSync('npm', ['pack', spec, '--pack-destination', dir], { stdio: 'pipe' });
    const [tarball] = await readdir(dir);
    execFileSync('tar', ['-xzf', path.join(dir, tarball), '-C', dir]);
    const base = path.join(dir, 'package');
    const files = new Map();
    for (const entry of await readdir(base, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const full = path.join(entry.parentPath, entry.name);
      files.set(path.relative(base, full), await readFile(full, 'utf8'));
    }
    return files;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The latest version on npm, or null when the package was never published. */
function publishedVersion(name) {
  try {
    return execFileSync('npm', ['view', name, 'version'], {
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();
  } catch (error) {
    // Only "not found" means unpublished; a network error must stop the release.
    if (String(error.stderr).includes('E404')) return null;
    throw error;
  }
}

async function main() {
  const manifest = path.join(apiDir, 'package.json');
  const pkg = JSON.parse(await readFile(manifest, 'utf8'));
  const published = publishedVersion(pkg.name);
  const changed =
    published === null ||
    packagesDiffer(await packedFiles(apiDir), await packedFiles(`${pkg.name}@${published}`));
  const bump = process.env.BUMP || 'patch';
  const version = changed ? nextVersion(pkg.version, published, bump) : published;

  if (changed) await stamp(version);
  console.log(changed ? `publish ${pkg.name}@${version}` : `no change since ${published}`);
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `publish=${changed}\nversion=${version}\n`);
  }
}

// Run only when executed directly, not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
