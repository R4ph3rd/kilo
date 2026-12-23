import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'interaction.css'), 'utf8');
const kilo = readFileSync(resolve(import.meta.dirname, 'kilo.css'), 'utf8');
const index = readFileSync(resolve(import.meta.dirname, '../index.css'), 'utf8');
const tokens = readFileSync(resolve(import.meta.dirname, '../tokens/tokens.css'), 'utf8');

describe('interaction styles (R-G7)', () => {
  it('is part of the package stylesheet, after kilo.css', () => {
    expect(index.indexOf('interaction.css')).toBeGreaterThan(index.indexOf('kilo.css'));
  });
  it('every :hover rule sits under @media (hover: hover)', () => {
    const start = css.indexOf('@media (hover: hover) {');
    expect(start).toBeGreaterThan(-1);
    // The only other :hover is the reset under (hover: none).
    const outside = css
      .replace(/@media \(hover: (hover|none)\) \{[\s\S]*?\n\}\n/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(outside).not.toContain(':hover');
  });
  it('kilo.css and the table rules carry no :hover outside @media (hover: hover) (F7)', () => {
    const strip = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(strip(kilo)).not.toContain(':hover');
    const block = css.slice(css.indexOf('@media (hover: hover) {'));
    expect(block).toContain('.kl-table tr.is-clickable:hover > td');
    expect(block).toContain('.kl-table__sort:hover');
    expect(block).toContain('.kl-table__handle:hover');
    expect(block).toContain('.kl-btn--danger-outline:hover');
  });
  it('clickable table rows hover on surface-hover', () => {
    expect(css).toMatch(
      /\.kl-table tr\.is-clickable:hover > td\s*\{\s*background:\s*var\(--surface-hover\)/,
    );
  });
  it('press and pressed states win over hover under the pointer (F13)', () => {
    const block = css.slice(css.indexOf('@media (hover: hover) {'));
    const at = (needle: string) => block.indexOf(needle);
    // Same specificity as the hover rule, so the press rule must come after it.
    expect(at('.kl-table tr.is-clickable:active > td')).toBeGreaterThan(
      at('.kl-table tr.is-clickable:hover > td'),
    );
    expect(block).toMatch(
      /\.kl-table tr\.is-clickable:active > td\s*\{\s*background:\s*var\(--line\)/,
    );
    expect(at(".kl-table__handle[aria-pressed='true']:hover")).toBeGreaterThan(
      at('.kl-table__handle:hover'),
    );
    expect(block).toMatch(
      /\.kl-table__handle\[aria-pressed='true'\]:hover\s*\{\s*background:\s*var\(--ink\);\s*color:\s*var\(--ink-inverse\)/,
    );
  });
  it('hover of a disabled control is excluded', () => {
    const start = css.indexOf('@media (hover: hover) {');
    const block = css.slice(start, css.indexOf('\n}\n', start));
    const selectors = block
      .split('{')
      .map((p) => p.split('}').pop() ?? '')
      .filter((p) => p.includes(':hover'));
    expect(selectors.length).toBeGreaterThan(10);
    for (const sel of selectors) {
      if (/\.kl-held__row|\.kl-refund__row|\.kl-swipe|\.kl-table/.test(sel)) continue; // rows and table parts, not disableable controls
      expect(sel, sel).toMatch(/:disabled|:has\(:disabled\)|:focus-within|\.kl-check/);
    }
  });
  it('reserves the scrollbar space so content changes never shift the layout', () => {
    expect(css).toMatch(/html\s*\{\s*scrollbar-gutter:\s*stable/);
    expect(css).toMatch(/\.kl-page__main[^{]*\{\s*scrollbar-gutter:\s*stable/);
  });
  it('scrolls the side nav inside its own column on a one-screen page', () => {
    expect(css).toMatch(/\.kl-page--aside\s*\{\s*grid-template-rows:\s*auto minmax\(0, 1fr\)/);
    expect(css).toMatch(
      /\.kl-page--aside \.kl-nav\s*\{[^}]*min-height:\s*0[^}]*overflow-y:\s*auto/,
    );
    expect(css).toMatch(/\.kl-page--aside \.kl-page__nav\s*\{[^}]*min-height:\s*0/);
  });
  it('nav padding is wider than the focus ring so the ring is not clipped', () => {
    expect(kilo).toMatch(/\.kl-nav\{[^}]*padding:var\(--space-2\)/);
  });
  it('uses tokens only: no hex colour and no px literal', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\d+px/);
  });
  it('hover colours exist in both themes', () => {
    const dark = tokens.slice(tokens.indexOf('[data-theme="dark"]'));
    for (const n of ['surface-hover', 'surface-sunken-hover']) {
      expect(tokens).toContain(`--${n}:`);
      expect(dark).toContain(`--${n}:`);
    }
  });
});
