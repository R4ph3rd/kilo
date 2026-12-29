// The /install/ download page of the GitHub Pages build (K-PLT-164): plain HTML, CSS and one
// script. Tokens, fonts and icons come from the design system, the AI prompts from
// install/PROMPT.md, so neither is copied by hand.
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The ```text blocks of PROMPT.md: [assistant that runs commands, assistant that only guides]. */
export function extractPrompts(markdown) {
  const blocks = [...markdown.matchAll(/^```text\r?\n([\s\S]*?)\r?\n```/gm)].map((m) => m[1]);
  if (blocks.length !== 2)
    throw new Error(`PROMPT.md: expected 2 text blocks, got ${blocks.length}`);
  return blocks;
}

export function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** A decorative Lucide icon, read from the design system's icons.ts. */
export function icon(source, name) {
  const found = source.match(new RegExp(`^\\s*['"]?${name}['"]?:\\s*'([^']*)'`, 'm'));
  if (!found) throw new Error(`no icon ${name} in icons.ts`);
  return (
    '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${found[1]}</svg>`
  );
}

/** Fills `{{PROMPT_RUN}}`, `{{PROMPT_GUIDE}}` and `{{ICON:name}}`; any other marker is an error. */
export function renderInstallPage(template, promptMarkdown, iconSource) {
  const [run, guide] = extractPrompts(promptMarkdown);
  const values = { PROMPT_RUN: escapeHtml(run), PROMPT_GUIDE: escapeHtml(guide) };
  return template.replace(/\{\{([^}]*)\}\}/g, (_, key) => {
    if (key.startsWith('ICON:')) return icon(iconSource, key.slice('ICON:'.length));
    if (Object.hasOwn(values, key)) return values[key];
    throw new Error(`unknown marker {{${key}}}`);
  });
}

/** Writes <out>/install/. */
export function buildInstallPage(root, out) {
  const source = resolve(root, 'scripts/pages/install');
  const ds = resolve(root, 'packages/design-system/src');
  const page = resolve(out, 'install');
  mkdirSync(resolve(page, 'styles'), { recursive: true });
  const read = (path) => readFileSync(path, 'utf8');
  writeFileSync(
    resolve(page, 'index.html'),
    renderInstallPage(
      read(resolve(source, 'index.html')),
      read(resolve(root, 'install/PROMPT.md')),
      read(resolve(ds, 'components/Icon/icons.ts')),
    ),
  );
  for (const file of ['page.css', 'page.js']) {
    copyFileSync(resolve(source, file), resolve(page, file));
  }
  // fonts.css points at ../fonts/: same layout as the design system. Licences go with the fonts.
  copyFileSync(resolve(ds, 'tokens/tokens.css'), resolve(page, 'styles/tokens.css'));
  copyFileSync(resolve(ds, 'styles/fonts.css'), resolve(page, 'styles/fonts.css'));
  cpSync(resolve(ds, 'fonts'), resolve(page, 'fonts'), { recursive: true });
}
