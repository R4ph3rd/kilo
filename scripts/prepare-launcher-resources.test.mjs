import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NODE_VERSION, nodeAsset, parseArgs, parseShasums } from './prepare-launcher-resources.mjs';

const HASH = 'a'.repeat(64);
const HASH2 = 'b'.repeat(64);

test('pinned version is a Node 22 release', () => {
  assert.match(NODE_VERSION, /^22\.\d+\.\d+$/);
});

test('asset names and URLs per platform', () => {
  const w = nodeAsset('22.1.2', 'win-x64');
  assert.equal(w.name, 'node-v22.1.2-win-x64.zip');
  assert.equal(w.url, 'https://nodejs.org/dist/v22.1.2/node-v22.1.2-win-x64.zip');
  assert.equal(w.shasumsUrl, 'https://nodejs.org/dist/v22.1.2/SHASUMS256.txt');
  assert.equal(w.innerPath, 'node-v22.1.2-win-x64/node.exe');
  assert.equal(w.exe, 'node.exe');
  const m = nodeAsset('22.1.2', 'darwin-arm64');
  assert.equal(m.name, 'node-v22.1.2-darwin-arm64.tar.gz');
  assert.equal(m.innerPath, 'node-v22.1.2-darwin-arm64/bin/node');
  assert.equal(nodeAsset('22.1.2', 'darwin-x64').name, 'node-v22.1.2-darwin-x64.tar.gz');
});

test('bad platform or version is rejected', () => {
  assert.throws(() => nodeAsset('22.1.2', 'freebsd'));
  assert.throws(() => nodeAsset('22.1', 'win-x64'));
  assert.throws(() => nodeAsset('22.1.2/../x', 'win-x64'));
});

test('parseShasums finds the exact file name', () => {
  const text = `${HASH}  node-v22.1.2-win-x64.zip\n${HASH2}  node-v22.1.2-win-x64.zip.sig\n${HASH2}  node-v22.1.2-darwin-x64.tar.gz\n`;
  assert.equal(parseShasums(text, 'node-v22.1.2-win-x64.zip'), HASH);
  assert.equal(parseShasums(text, 'node-v22.1.2-darwin-x64.tar.gz'), HASH2);
  assert.throws(() => parseShasums(text, 'node-v22.1.2-darwin-arm64.tar.gz'));
});

test('parseArgs', () => {
  assert.deepEqual(
    parseArgs(['--server', 's', '--platform', 'win-x64', '--node-version', '22.1.2']),
    {
      server: 's',
      platform: 'win-x64',
      nodeVersion: '22.1.2',
    },
  );
  assert.equal(parseArgs(['--print-node-version']).printNodeVersion, true);
  assert.throws(() => parseArgs(['--server']));
  assert.throws(() => parseArgs(['--nope']));
});
