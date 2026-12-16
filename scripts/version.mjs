#!/usr/bin/env node
// Prints the Kilo software version: the version of the root package.json (single source, K-PLT-051).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
process.stdout.write(`${pkg.version}\n`);
