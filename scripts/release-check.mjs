#!/usr/bin/env node
// Refuses a publishing release run before anything is built: the release vX.Y.Z must not be
// published yet, and its CHANGELOG section must not be a placeholder.
// Usage: node scripts/release-check.mjs <version> [changelog path]
// Needs the GitHub CLI (`gh`, with GH_TOKEN in CI). Exits 1 when the release must not proceed.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { extractSection, headingPattern } from './release-notes.mjs';

const PLACEHOLDERS = [
  ['unreleased', /\bunreleased\b/i],
  ['(en cours)', /\(\s*en\s+cours\s*\)/i],
  ['TODO', /\bTODO\b/i],
];

/** Returns why the CHANGELOG section of `version` (heading included) cannot be published. */
export function changelogErrors(changelog, version) {
  const body = extractSection(changelog, version);
  if (body === null) return [`No non-empty "## [${version}]" section in the CHANGELOG`];
  const pattern = headingPattern(version);
  const heading = changelog.split(/\r?\n/).find((l) => pattern.test(l));
  const section = `${heading}\n${body}`;
  return PLACEHOLDERS.filter(([, re]) => re.test(section)).map(
    ([label]) => `The CHANGELOG section for ${version} still contains "${label}"`,
  );
}

/**
 * Reads the result of `gh api .../releases/tags/<tag>`, which finds published releases only
 * (a draft answers 404). Any other failure throws, so an API error never counts as "free".
 */
export function isPublished({ status, stderr, error }) {
  if (error) throw new Error(`Cannot run gh: ${error.message}`);
  if (status === 0) return true;
  if (/\(HTTP 404\)/.test(stderr)) return false;
  throw new Error(`gh api failed (exit ${status}): ${stderr.trim()}`);
}

function main() {
  const version = (process.argv[2] ?? '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    process.stderr.write('Usage: node scripts/release-check.mjs <X.Y.Z> [CHANGELOG.md]\n');
    process.exit(2);
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const path = process.argv[3] ?? join(root, 'CHANGELOG.md');
  const tag = `v${version}`;
  const errors = [];
  try {
    errors.push(...changelogErrors(readFileSync(path, 'utf8'), version));
    // gh replaces {owner}/{repo} from GH_REPO or the git remote of the checkout.
    const view = spawnSync('gh', ['api', '--silent', `repos/{owner}/{repo}/releases/tags/${tag}`], {
      encoding: 'utf8',
    });
    if (isPublished(view)) {
      errors.push(`Release ${tag} is already published: bump the version to release again`);
    }
  } catch (e) {
    errors.push(e.message);
  }
  if (errors.length > 0) {
    for (const message of errors) process.stderr.write(`::error::${message}\n`);
    process.exit(1);
  }
  process.stdout.write(`release ${tag} can be published\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
