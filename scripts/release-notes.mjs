#!/usr/bin/env node
// Prints the `## [X.Y.Z]` section of CHANGELOG.md (heading excluded) for the GitHub Release notes.
// Usage: node scripts/release-notes.mjs <version> [changelog path]
// Exits 1 with a message when the section is missing or empty.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Matches the `## [version]` heading line of a CHANGELOG section. */
export function headingPattern(version) {
  return new RegExp(`^##\\s+\\[${version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\](\\s|$)`);
}

/** Returns the trimmed body of the `## [version]` section, or null when absent or empty. */
export function extractSection(changelog, version) {
  const lines = changelog.replace(/\r\n/g, '\n').split('\n');
  const heading = headingPattern(version);
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s/.test(lines[i])) {
      end = i;
      break;
    }
  }
  const body = lines
    .slice(start + 1, end)
    .join('\n')
    .trim();
  return body === '' ? null : body;
}

const invokedDirectly = process.argv[1] === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const version = (process.argv[2] ?? '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    process.stderr.write('Usage: node scripts/release-notes.mjs <X.Y.Z> [CHANGELOG.md]\n');
    process.exit(2);
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const path = process.argv[3] ?? join(root, 'CHANGELOG.md');
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    process.stderr.write(`Cannot read ${path}: ${e.message}\n`);
    process.exit(1);
  }
  const section = extractSection(text, version);
  if (section === null) {
    process.stderr.write(`No non-empty "## [${version}]" section in ${path}\n`);
    process.exit(1);
  }
  process.stdout.write(`${section}\n`);
}
