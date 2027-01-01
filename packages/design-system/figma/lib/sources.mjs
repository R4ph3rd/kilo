// Fingerprint of everything the Figma files are generated from. The CI staleness check ignores the
// measured geometry (it differs between machines), so this is what catches a change that only moves
// or resizes things. Plain Node, no browser: scripts/ can call it.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inputsOf } from './date.mjs';

// Tests do not feed the generator; dot files and editor leftovers differ from machine to machine.
const skipped = (name) => /\.test\./.test(name) || /^\.|~$|^Thumbs\.db$/.test(name);

/** Files under `path` (itself an input, so never skipped), as `/` separated paths from `root`. */
function walk(root, path) {
  if (!statSync(join(root, path)).isDirectory()) return [path];
  return readdirSync(join(root, path))
    .filter((name) => !skipped(name))
    .flatMap((name) => walk(root, `${path}/${name}`));
}

function gitList(root, args, inputs) {
  return execFileSync('git', ['ls-files', '-z', ...args, '--', ...inputs], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
}

/** The listed files that count: below an input, no part of the path is a skipped name. */
const counted = (paths, inputs) =>
  paths.filter((path) =>
    inputs.some(
      (input) =>
        path === input ||
        (path.startsWith(`${input}/`) &&
          !path
            .slice(input.length + 1)
            .split('/')
            .some(skipped)),
    ),
  );

/**
 * The tracked files of the inputs, so that a stray local file changes nothing. Without git (a ZIP
 * download, no git binary) the directories are walked instead. `.git` is looked for at `root`
 * only: a parent repository (a home directory under git) does not know these files.
 */
function files(root, inputs) {
  // A missing input fails in both cases.
  inputs.forEach((input) => statSync(join(root, input)));
  if (existsSync(join(root, '.git'))) {
    try {
      // A tracked file deleted from the working tree is still listed.
      return counted(gitList(root, [], inputs), inputs).filter((p) => existsSync(join(root, p)));
    } catch {
      // No usable git: walk.
    }
  }
  return inputs.flatMap((input) => walk(root, input));
}

/** Input files git does not track yet, hence missing from the fingerprint. */
export function untrackedInputs(root, inputs = inputsOf(root)) {
  try {
    if (!existsSync(join(root, '.git'))) return [];
    return counted(gitList(root, ['--others', '--exclude-standard'], inputs), inputs);
  } catch {
    return [];
  }
}

/** The generator reads only `version` from the root package.json: the rest must change nothing. */
function fingerprinted(root, path) {
  if (path !== 'package.json') return content(join(root, path));
  const { version } = JSON.parse(readFileSync(join(root, path), 'utf8'));
  return Buffer.from(JSON.stringify({ version }));
}

/** A checkout may turn LF into CRLF in text files. Binary files (with a NUL byte) are left alone. */
function content(file) {
  const bytes = readFileSync(file);
  if (bytes.includes(0)) return bytes;
  return Buffer.from(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
}

/**
 * @param {string} root the repository root
 * @param {string[]} [inputs] files and directories relative to it
 * @returns {string} sha256, 64 hexadecimal characters
 */
export function sourcesFingerprint(root, inputs = inputsOf(root)) {
  const hash = createHash('sha256');
  // Code unit order, not the locale's.
  for (const path of files(root, inputs).sort()) {
    const bytes = fingerprinted(root, path);
    hash.update(`${path}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest('hex');
}
