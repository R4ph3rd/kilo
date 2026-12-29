import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { injectBoot, normalizeBase } from './build-pages.mjs';
import { extractPrompts, renderInstallPage } from './pages/build-install.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('normalizeBase gives one leading and one trailing slash', () => {
  for (const raw of ['kilo', '/kilo', '/kilo/']) assert.equal(normalizeBase(raw), '/kilo/');
  assert.equal(normalizeBase('/'), '/');
});

test('injectBoot puts the boot script in the head, before the bundle', () => {
  const html = '<head><title>Kilo</title><script type="module" src="/a.js"></script></head>';
  const out = injectBoot(html, '/kilo/');
  assert.ok(out.indexOf('/kilo/pages-boot.js') < out.indexOf('/a.js'));
  assert.throws(() => injectBoot('<head></head>', '/kilo/'));
});

test('the install page carries both prompts of PROMPT.md, escaped, and no marker left', () => {
  const prompts = read('../install/PROMPT.md');
  const icons = read('../packages/design-system/src/components/Icon/icons.ts');
  const html = renderInstallPage(read('./pages/install/index.html'), prompts, icons);
  const [run, guide] = extractPrompts(prompts);
  for (const text of [run, guide]) assert.ok(html.includes(text.split('\n')[0]));
  assert.ok(!html.includes('{{'));
  assert.match(html, /href="https:\/\/github\.com\/R4ph3rd\/kilo\/releases\/latest"/);
  assert.equal(
    renderInstallPage('{{PROMPT_RUN}}', '```text\n<a&\n```\n```text\nb\n```', ''),
    '&lt;a&amp;',
  );
  assert.throws(() => renderInstallPage('{{NOPE}}', prompts, icons), /unknown marker/);
  assert.throws(() => renderInstallPage('{{ICON:nope}}', prompts, icons), /no icon/);
});
