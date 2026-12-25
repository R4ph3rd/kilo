#!/usr/bin/env node
// Writes the standalone customisation template of a shop (K-PLT-144): the prebuilt store, the
// editable `site/` folder, a checker with no dependency, guardrails for LLM tools and workflows.
// Usage: node scripts/export-boutique.mjs <outDir>   (<outDir> absent, empty or holding only .git)
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { buildStore, loadStoreModules, repoRoot, storeRoot } from './site-check/store.mjs';

const templateDir = join(repoRoot, 'scripts/boutique-template');

/** One French line per limited text of the section catalogue, so the guide cannot drift. */
export function limitsTable(sectionFields) {
  const lines = ['| Section | Champ | Caractères au plus | Lettres par mot au plus |'];
  lines.push('| --- | --- | --- | --- |');
  for (const [section, fields] of Object.entries(sectionFields)) {
    for (const [field, spec] of Object.entries(fields)) {
      if (spec.kind !== 'text' && spec.kind !== 'texts') continue;
      lines.push(`| ${section} | ${field} | ${spec.max} | ${spec.maxWord ?? 24} |`);
    }
  }
  return lines.join('\n');
}

/**
 * The prompt library for novices. Its one source is `scripts/boutique-template/prompts.fr.json`
 * (`{ version, prompts: [{ id, title, when, text }] }`): the template gets that file and the
 * generated PROMPTS.md, and the desktop guide imports the same JSON by a relative path.
 */
export function promptsMarkdown({ version, prompts }) {
  const blocks = prompts.map(
    (p) => `## ${p.title}\n\n${p.when}\n\n\`\`\`text\n${p.text}\n\`\`\`\n`,
  );
  return [
    '# Demandes toutes prêtes pour l’assistant\n',
    'Ouvrez ce dossier avec votre assistant, copiez une demande, remplacez les mots entre crochets,',
    'puis envoyez-la.\n',
    `Version ${version}. Fichier produit à partir de prompts.fr.json.\n`,
    ...blocks,
  ].join('\n');
}

/** Bundles the validator and the folder rules into `<outDir>/site-check.mjs`. */
async function buildChecker(outDir) {
  const conditions = ['source', 'node', 'import', 'default'];
  await build({
    configFile: false,
    root: repoRoot,
    publicDir: false,
    logLevel: 'warn',
    resolve: { conditions },
    ssr: { noExternal: true, target: 'node', resolve: { conditions } },
    build: {
      ssr: join(repoRoot, 'scripts/site-check/standalone.mjs'),
      outDir,
      emptyOutDir: false,
      target: 'node20',
      minify: false,
      rollupOptions: { output: { entryFileNames: 'site-check.mjs' } },
    },
  });
}

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage : node scripts/export-boutique.mjs <dossier de sortie>');
    process.exit(2);
  }
  const out = resolve(process.env.INIT_CWD ?? process.cwd(), arg);
  // Never overwrites: a shop's customised site/ could be in there.
  if (existsSync(out) && readdirSync(out).some((name) => name !== '.git')) {
    console.error(`Le dossier ${out} n’est pas vide : choisissez un dossier neuf.`);
    process.exit(1);
  }
  mkdirSync(out, { recursive: true });

  const dist = join(out, 'dist');
  await buildStore(dist);
  // The deployment copies the shop's own site/ there; demo mode until a server address is set.
  rmSync(join(dist, 'site'), { recursive: true, force: true });
  writeFileSync(join(dist, 'config.json'), '{ "apiBaseUrl": "", "demo": true }\n');

  const site = join(out, 'site');
  cpSync(join(storeRoot, 'site'), site, { recursive: true });
  copyFileSync(
    join(storeRoot, 'src/site/site.config.schema.json'),
    join(site, 'site.config.schema.json'),
  );
  const configPath = join(site, 'site.config.json');
  const config = readFileSync(configPath, 'utf8');
  writeFileSync(
    configPath,
    config.replace(/("\$schema"\s*:\s*)"[^"]*"/, '$1"./site.config.schema.json"'),
  );

  cpSync(templateDir, out, { recursive: true });
  const [catalogue] = await loadStoreModules('/src/site/catalogue.ts');
  const guide = readFileSync(join(out, 'AGENTS.md'), 'utf8').replace(
    '<!-- LIMITES -->',
    limitsTable(catalogue.SECTION_FIELDS),
  );
  writeFileSync(join(out, 'AGENTS.md'), guide);
  writeFileSync(join(out, 'CLAUDE.md'), guide);
  const library = JSON.parse(readFileSync(join(out, 'prompts.fr.json'), 'utf8'));
  writeFileSync(join(out, 'PROMPTS.md'), promptsMarkdown(library));
  writeFileSync(join(out, '.gitignore'), '_site/\nnode_modules/\n.DS_Store\nThumbs.db\n');

  await buildChecker(join(out, 'tools'));
  console.log(`Modèle de boutique écrit dans ${out}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
