import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'interaction.css'), 'utf8');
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
  it('hover of a disabled control is excluded', () => {
    const start = css.indexOf('@media (hover: hover) {');
    const block = css.slice(start, css.indexOf('\n}\n', start));
    const selectors = block
      .split('{')
      .map((p) => p.split('}').pop() ?? '')
      .filter((p) => p.includes(':hover'));
    expect(selectors.length).toBeGreaterThan(10);
    for (const sel of selectors) {
      if (/\.kl-held__row|\.kl-refund__row|\.kl-swipe/.test(sel)) continue; // rows, not controls
      expect(sel, sel).toMatch(/:disabled|:has\(:disabled\)|:focus-within|\.kl-check/);
    }
  });
  it('reserves the scrollbar space so content changes never shift the layout', () => {
    expect(css).toMatch(/html\s*\{\s*scrollbar-gutter:\s*stable/);
    expect(css).toMatch(/\.kl-page__main[^{]*\{\s*scrollbar-gutter:\s*stable/);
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
