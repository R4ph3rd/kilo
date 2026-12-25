/* global fetch */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promptsMarkdown } from './export-boutique.mjs';
import { imageSize } from './site-check/rules.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'kilo-boutique-'));
const template = join(work, 'template');

const node = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });

before(() => {
  const res = node(root, 'scripts/export-boutique.mjs', template);
  assert.equal(res.status, 0, res.stderr);
});
after(() => rmSync(work, { recursive: true, force: true }));

/** A fresh copy of the exported template, then the checker run after `change`. */
let copies = 0;
function check(change) {
  const dir = join(work, `copy-${copies++}`);
  cpSync(template, dir, { recursive: true });
  const configPath = join(dir, 'site/site.config.json');
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  change({ dir, config });
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return node(work, join(dir, 'tools/site-check.mjs'));
}

/** A PNG header of the given size, padded to `bytes`. */
function png(width, height, bytes = 64) {
  const b = Buffer.alloc(bytes);
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

test('the template holds the store, the site folder, the guardrails and the workflows', () => {
  for (const path of [
    'dist/index.html',
    'site/site.config.json',
    'site/site.config.schema.json',
    'tools/site-check.mjs',
    'AGENTS.md',
    'CLAUDE.md',
    'README.md',
    'prompts.fr.json',
    'PROMPTS.md',
    'tools/preview.mjs',
    '.github/workflows/check.yml',
    '.github/workflows/pages.yml',
  ])
    assert.ok(existsSync(join(template, path)), path);
  assert.ok(!existsSync(join(template, 'dist/site')));
  const read = (p) => readFileSync(join(template, p), 'utf8');
  assert.match(read('site/site.config.json'), /"\$schema": "\.\/site\.config\.schema\.json"/);
  assert.match(read('AGENTS.md'), /\| hero \| headline \| 14 \| 8 \|/);
  // Relative asset addresses: the build works under any GitHub Pages path.
  assert.doesNotMatch(read('dist/index.html'), /(src|href)="\//);
  // No bare import: the checker needs no installed package.
  assert.doesNotMatch(read('tools/site-check.mjs'), /from ["'](?!node:)[^."']/);
});

test('each prompt is unique, complete, keeps to site/ and runs the checker', () => {
  const source = readFileSync(join(root, 'scripts/boutique-template/prompts.fr.json'), 'utf8');
  const library = JSON.parse(source);
  assert.ok(Number.isInteger(library.version));
  const ids = library.prompts.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const prompt of library.prompts) {
    for (const key of ['id', 'title', 'when', 'text'])
      assert.ok(prompt[key], `${prompt.id} ${key}`);
    assert.match(prompt.text, /site\//, prompt.id);
    assert.match(prompt.text, /node tools\/site-check\.mjs/, prompt.id);
    assert.doesNotMatch(prompt.text, /```/, prompt.id);
  }
  assert.equal(readFileSync(join(template, 'prompts.fr.json'), 'utf8'), source);
  assert.equal(readFileSync(join(template, 'PROMPTS.md'), 'utf8'), promptsMarkdown(library));
});

test('the preview serves _site/ on localhost and nothing outside it', async () => {
  assert.equal(node(template, 'tools/assemble.mjs').status, 0);
  const server = spawn(process.execPath, [join(template, 'tools/preview.mjs'), '0']);
  try {
    const [line] = await once(server.stdout, 'data');
    const url = /http:\/\/localhost:\d+/.exec(String(line))[0];
    assert.equal((await fetch(`${url}/`)).status, 200);
    assert.equal((await fetch(`${url}/site/site.config.json`)).status, 200);
    assert.equal((await fetch(`${url}/..%2fREADME.md`)).status, 404);
  } finally {
    server.kill();
  }
});

test('the sample themed site of the Pages build passes the checker', () => {
  const res = node(template, 'tools/site-check.mjs', join(root, 'scripts/pages/sample-site'));
  assert.equal(res.status, 0, res.stderr);
});

test('an export never overwrites a folder that has content', () => {
  const res = node(root, 'scripts/export-boutique.mjs', template);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /n’est pas vide/);
});

test('the untouched template passes', () => {
  const res = check(() => {});
  assert.equal(res.status, 0, res.stderr);
});

test('reordering sections, switching preset and adding a photo passes', () => {
  const res = check(({ dir, config }) => {
    [config.sections[2], config.sections[3]] = [config.sections[3], config.sections[2]];
    config.theme = { preset: 'primeur' };
    writeFileSync(join(dir, 'site/images/logo.png'), png(400, 400));
    config.logo = 'images/logo.png';
  });
  assert.equal(res.status, 0, res.stderr);
});

const refused = [
  [
    'an unknown section',
    ({ config }) => config.sections.unshift({ id: 'video', type: 'video', visible: true }),
    /site\.config\.json \$\.sections\[0\]\.type : Type de section inconnu/,
  ],
  [
    'a low-contrast colour',
    ({ config }) => (config.theme = { brand: '#eeeeee' }),
    /\$\.theme\.brand : .*[Cc]ontraste/,
  ],
  [
    'a file outside the allowed list',
    ({ dir }) => writeFileSync(join(dir, 'site/script.js'), 'alert(1)'),
    /site\/script\.js : fichier non autorisé/,
  ],
  [
    'an SVG',
    ({ dir }) => writeFileSync(join(dir, 'site/images/a.svg'), '<svg/>'),
    /site\/images\/a\.svg : les images SVG sont interdites/,
  ],
  [
    'a heavy image, with its JSON path',
    ({ dir, config }) => {
      writeFileSync(join(dir, 'site/images/big.png'), png(10, 10, 1024 * 1024 + 1));
      config.logo = 'images/big.png';
    },
    /site\/images\/big\.png \(utilisé par \$\.logo\) : image trop lourde/,
  ],
  [
    'an image with too many pixels',
    ({ dir }) => writeFileSync(join(dir, 'site/images/wide.png'), png(2401, 10)),
    /image trop grande \(2401 x 10 pixels\)/,
  ],
  [
    'a file that is not the image it claims to be',
    ({ dir }) => writeFileSync(join(dir, 'site/images/fake.jpg'), '<svg/>'),
    /n’est pas une image jpeg/,
  ],
  [
    'a folder over 15 MB',
    ({ dir }) => {
      for (let i = 0; i < 16; i++)
        writeFileSync(join(dir, `site/images/${i}.png`), png(10, 10, 1024 * 1024));
    },
    /dossier trop lourd/,
  ],
  [
    'a missing image',
    ({ config }) => (config.logo = 'images/absent.png'),
    /\$\.logo : Fichier introuvable/,
  ],
];

for (const [name, change, message] of refused) {
  test(`${name} fails`, () => {
    const res = check(change);
    assert.equal(res.status, 1, res.stdout);
    assert.match(res.stderr, message);
  });
}

test('the guard refuses a change outside site/, committed or not', () => {
  const dir = join(work, 'guard');
  cpSync(template, dir, { recursive: true });
  const git = (...args) => {
    const res = spawnSync(
      'git',
      [
        '-c',
        'user.name=test',
        '-c',
        'user.email=test@localhost',
        '-c',
        'commit.gpgsign=false',
      ].concat(args),
      { cwd: dir, encoding: 'utf8' },
    );
    assert.equal(res.status, 0, res.stderr);
  };
  const guard = (...args) => node(dir, 'tools/site-guard.mjs', ...args);
  git('init', '--quiet');
  git('add', '--all');
  git('commit', '--quiet', '-m', 'init');

  writeFileSync(join(dir, 'site/images/photo é.png'), png(10, 10));
  assert.equal(guard().status, 0);
  git('add', '--all');
  git('commit', '--quiet', '-m', 'site');
  assert.equal(guard('HEAD^').status, 0);

  writeFileSync(join(dir, 'dist/index.html'), 'changed');
  assert.match(guard().stderr, /en dehors du dossier site\/ :\n- dist\/index\.html/);
  git('add', '--all');
  git('commit', '--quiet', '-m', 'dist');
  assert.equal(guard('HEAD^').status, 1);
});

test('the deployment folder takes site/ and only an https server address', () => {
  const run = (url) =>
    spawnSync(process.execPath, [join(template, 'tools/assemble.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, KILO_API_URL: url },
    });
  const config = () => readFileSync(join(template, '_site/config.json'), 'utf8');
  assert.equal(run('').status, 0);
  assert.deepEqual(JSON.parse(config()), { apiBaseUrl: '', demo: true });
  assert.ok(existsSync(join(template, '_site/site/site.config.json')));
  assert.equal(run('https://boutique.example').status, 0);
  assert.deepEqual(JSON.parse(config()), { apiBaseUrl: 'https://boutique.example' });
  assert.equal(run('http://boutique.example').status, 1);
});

test('image sizes are read from JPEG, WebP and AVIF headers', () => {
  const jpeg = Buffer.from('ffd8ffe000040000ffc0000b080258032001011100ffd9', 'hex');
  assert.deepEqual(imageSize(jpeg, 'jpeg'), { width: 800, height: 600 });
  const webp = Buffer.alloc(30);
  webp.write('RIFF', 0);
  webp.write('WEBPVP8X', 8);
  webp.writeUIntLE(799, 24, 3);
  webp.writeUIntLE(599, 27, 3);
  assert.deepEqual(imageSize(webp, 'webp'), { width: 800, height: 600 });
  const avif = Buffer.alloc(32);
  avif.writeUInt32BE(16, 0);
  avif.write('ftypavif', 4);
  avif.write('ispe', 16);
  avif.writeUInt32BE(800, 24);
  avif.writeUInt32BE(600, 28);
  assert.deepEqual(imageSize(avif, 'avif'), { width: 800, height: 600 });
});
