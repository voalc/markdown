// The command as users run it: the built files, laid out like the published package.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApi, buildCli } from '../scripts/build-api.mjs';
import { convert, formats } from '../api/index.js';

const api = fileURLToPath(new URL('../api/', import.meta.url));
let dir; // the temporary "installed package", also the working folder of every run

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'markdown-studio-cli-'));
  await mkdir(path.join(dir, 'dist'));
  for (const [name, code] of await buildApi()) await writeFile(path.join(dir, 'dist', name), code);
  await writeFile(path.join(dir, 'dist/cli.mjs'), await buildCli());
  await copyFile(path.join(api, 'package.json'), path.join(dir, 'package.json'));
  await writeFile(path.join(dir, 'in.md'), '**bold** *it*\n');
});

after(() => rm(dir, { recursive: true, force: true }));

/** Run the command; resolves with its exit code, stdout and stderr. */
function cli(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(dir, 'dist/cli.mjs'), ...args], { cwd: dir });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    child.stdin.on('error', () => {}); // the command may exit without reading
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(input);
  });
}

/** A failed run: non-zero, nothing on stdout, one short line on stderr. */
async function fails(args, message, input) {
  const { code, stdout, stderr } = await cli(args, input);
  assert.equal(code, 1, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, /^markdown-studio: [^\n]+\n$/);
  assert.match(stderr, message);
}

test('the command imports the built library and carries no converter of its own', async () => {
  const code = await buildCli();
  assert.ok(code.startsWith('#!/usr/bin/env node\n'));
  const imports = [...code.matchAll(/\bfrom\s*"([^"]+)"/g)].map((match) => match[1]);
  assert.ok(imports.includes('./markdown-studio.mjs'));
  assert.deepEqual(
    imports.filter((from) => from !== './markdown-studio.mjs' && !from.startsWith('node:')),
    []
  );
  assert.ok(!code.includes('function toSlack'));
});

test('the formats are the ones named by OutputFormat', async () => {
  const types = await readFile(path.join(api, 'index.d.ts'), 'utf8');
  const union = /export type OutputFormat =([\s\S]*?);/.exec(types)[1];
  const named = [...union.matchAll(/\| '([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(
    formats().map(({ id }) => id),
    named
  );
});

test('every format writes what the library writes, from a file', async () => {
  const source = await readFile(path.join(dir, 'in.md'), 'utf8');
  for (const { id } of formats()) {
    const result = await cli([id, 'in.md']);
    assert.deepEqual(result, { code: 0, stdout: convert(source, id), stderr: '' }, id);
  }
});

test('stdin is read when there is no file or the file is "-"', async () => {
  for (const args of [['slack'], ['slack', '-']]) {
    const result = await cli(args, '**héllo** 🎉');
    assert.deepEqual(result, { code: 0, stdout: '*héllo* 🎉\n', stderr: '' });
  }
  assert.equal((await cli(['gfm'])).code, 0, 'empty input is not an error');
});

test('-o and --output write a file; "-" means stdout', async () => {
  for (const flag of ['-o', '--output']) {
    const result = await cli(['slack', 'in.md', flag, 'out.txt']);
    assert.deepEqual(result, { code: 0, stdout: '', stderr: '' });
    assert.equal(await readFile(path.join(dir, 'out.txt'), 'utf8'), '*bold* _it_\n');
  }
  assert.equal((await cli(['slack', 'in.md', '-o', '-'])).stdout, '*bold* _it_\n');
});

test('a failed run leaves the -o file alone', async () => {
  await writeFile(path.join(dir, 'keep.txt'), 'old');
  await fails(['gfm', 'missing.md', '-o', 'keep.txt'], /cannot read/);
  await fails(['gfm', '-o', 'keep.txt'], /too deeply/, '> '.repeat(50_000));
  assert.equal(await readFile(path.join(dir, 'keep.txt'), 'utf8'), 'old');
});

test('--strict indents code for old Reddit', async () => {
  const code = '```js\nx\n```';
  assert.equal((await cli(['reddit', '--strict'], code)).stdout, '    x\n');
  assert.match((await cli(['reddit'], code)).stdout, /```/);
});

test('--warnings reports adapted and lost features on stderr only', async () => {
  const source = 'Ending: ||secret||';
  const quiet = await cli(['slack'], source);
  const loud = await cli(['slack', '--warnings'], source);
  assert.equal(quiet.stderr, '');
  assert.equal(loud.code, 0);
  assert.equal(loud.stdout, quiet.stdout);
  assert.match(loud.stderr, /^markdown-studio: lost in Slack mrkdwn: Spoiler \(1x\): /);
});

test('--warnings reports filtered HTML with its line, for every kind of format', async () => {
  const source = 'ok\n\n<script>alert(1)</script>\n';
  for (const { id } of formats()) {
    const { code, stdout, stderr } = await cli([id, '--warnings'], source);
    assert.equal(code, 0, id);
    assert.match(stderr, /line 3: <script> is not allowed/, id);
    assert.ok(!stdout.includes('alert(1)</script>'), id);
  }
});

test('--help lists the formats and flags; --version matches package.json', async () => {
  const help = await cli(['--help']);
  assert.equal(help.code, 0);
  assert.equal(help.stderr, '');
  for (const word of [...formats().map((f) => f.id), '--output', '--strict', '--warnings']) {
    assert.ok(help.stdout.includes(word), word);
  }
  const { version } = JSON.parse(await readFile(path.join(api, 'package.json'), 'utf8'));
  assert.deepEqual(await cli(['--version']), { code: 0, stdout: `${version}\n`, stderr: '' });
});

test('bad calls fail with a short message', async () => {
  await fails([], /no format given/);
  await fails(['pdf'], /unknown format "pdf" \(use gfm, /);
  await fails(['__proto__'], /unknown format/);
  await fails(['gfm', 'in.md', 'in.md'], /only one input file/);
  await fails(['gfm', '--nope'], /Unknown option '--nope'/);
  await fails(['gfm', '-o'], /argument missing/);
});

test('--extension loads a built-in or a JSON file', async () => {
  const built = await cli(['slack-blocks', '--extension', 'slack-blocks'], '# Hi');
  assert.equal(JSON.parse(built.stdout).blocks[0].type, 'header');
  const json = { root: { embeds: '{items}' }, default: { description: '{text}' } };
  const dialects = [{ name: 'embeds', base: 'discord', json }];
  await writeFile(path.join(dir, 'e.json'), JSON.stringify({ format: 1, name: 'e', dialects }));
  const own = await cli(['embeds', '--extension', 'e.json'], 'a "quote"');
  assert.deepEqual(JSON.parse(own.stdout), { embeds: [{ description: 'a "quote"' }] });
  await fails(['gfm', '--extension', 'nope'], /unknown extension/);
  await fails(['gfm', '--extension', 'in.md.json'], /cannot read/);
});

test('there is no way to allow unsafe HTML', async () => {
  for (const flag of ['--allow-unsafe', '--unsafe']) {
    await fails(['html', flag], /Unknown option/);
  }
});

test('file and conversion errors fail with a short message', async () => {
  await fails(['gfm', 'missing.md'], /cannot read missing\.md: no such file/);
  await fails(['gfm', '.'], /cannot read \.: it is a directory/);
  await fails(['gfm', 'in.md', '-o', 'no/such/out.md'], /cannot write no\/such\/out\.md/);
  await fails(['gfm'], /the limit is 200000/, 'a'.repeat(200_001));
  await assert.rejects(access(path.join(dir, 'no')));
});

test('a reader that closes the pipe early is not an error', async () => {
  await writeFile(path.join(dir, 'big.md'), 'line\n\n'.repeat(30_000));
  const child = spawn(process.execPath, ['dist/cli.mjs', 'gfm', 'big.md'], { cwd: dir });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
  child.stdout.once('data', () => child.stdout.destroy());
  const code = await new Promise((resolve) => child.on('close', resolve));
  assert.deepEqual({ code, stderr }, { code: 0, stderr: '' });
});
