// Apart from files.mjs, which scripts/ imports in jobs that only need Node.
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import prettier from 'prettier';
import { manifestUi } from './files.mjs';

/** Writes the screen chunk files and the manifest that lists them, formatted as `--check` wants. */
export async function writeChunks(dir, files) {
  for (const name of readdirSync(dir))
    if (/^screens-\d+\.html$/.test(name)) rmSync(join(dir, name));
  for (const f of files) writeFileSync(join(dir, `${f.name}.html`), f.content);
  const path = join(dir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(path, 'utf8'));
  const ui = manifestUi(files.map((f) => f.name));
  if (JSON.stringify(manifest.ui) === JSON.stringify(ui)) return;
  const json = JSON.stringify({ ...manifest, ui }, null, 2);
  writeFileSync(path, await prettier.format(json, { parser: 'json', printWidth: 100 }));
}
