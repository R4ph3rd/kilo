// Fingerprint of everything the Figma files are generated from. The CI staleness check ignores the
// measured geometry (it differs between machines), so this is what catches a change that only moves
// or resizes things. Plain Node, no browser: scripts/ can call it.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { INPUTS } from './date.mjs';

// Tests do not feed the generator; dot files and editor leftovers differ from machine to machine.
const skipped = (name) => /\.test\./.test(name) || /^\.|~$|^Thumbs\.db$/.test(name);

/** Files under `path` (itself an input, so never skipped), as `/` separated paths from `root`. */
function files(root, path) {
  if (!statSync(join(root, path)).isDirectory()) return [path];
  return readdirSync(join(root, path))
    .filter((name) => !skipped(name))
    .flatMap((name) => files(root, `${path}/${name}`));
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
export function sourcesFingerprint(root, inputs = INPUTS) {
  const hash = createHash('sha256');
  // Code unit order, not the locale's.
  for (const path of inputs.flatMap((input) => files(root, input)).sort()) {
    const bytes = content(join(root, path));
    hash.update(`${path}\0${bytes.length}\0`);
    hash.update(bytes);
  }
  return hash.digest('hex');
}
