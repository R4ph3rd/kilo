import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../tokens/tokens.json';
import { breakpointTokens } from '../tokens/tokens';

const css = readFileSync(resolve(import.meta.dirname, 'storefront.css'), 'utf8');
const index = readFileSync(resolve(import.meta.dirname, '../index.css'), 'utf8');
const tokensCss = readFileSync(resolve(import.meta.dirname, '../tokens/tokens.css'), 'utf8');

describe('storefront styles', () => {
  it('index.css pulls the storefront styles in', () => {
    expect(index).toContain('./styles/storefront.css');
  });
  it('uses no hex colour, no rgb() and no pixel value (except 1px hairlines and media query widths)', () => {
    const body = css
      .replace(/@media[^{]*\{/g, '{')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/outline(-offset)?:[^;}]*/g, ''); // focus ring: 3px solid, offset 2px, as kilo.css
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(body).not.toMatch(/\brgba?\(/);
    expect(body).not.toMatch(/(?<![\d.])(?!1px)\d+px/);
  });
  it('breakpoint tokens exist as names, values and custom properties', () => {
    expect([...breakpointTokens]).toEqual(tokens.breakpoint.tokens.map((t) => t.name));
    for (const t of tokens.breakpoint.tokens) {
      expect(tokensCss).toContain(`--${t.name}: ${t.value};`);
    }
  });
  it('every media query width in the stylesheet is a breakpoint token (or one below it)', () => {
    const widths = new Set<number>();
    for (const t of tokens.breakpoint.tokens) {
      const px = Number.parseInt(t.value, 10);
      widths.add(px);
      widths.add(px - 1);
    }
    const found = [...css.replace(/\s+/g, '').matchAll(/\((?:min|max)-width:(\d+)px\)/g)].map((m) =>
      Number(m[1]),
    );
    expect(found.length).toBeGreaterThan(8);
    for (const w of found) expect(widths.has(w), String(w)).toBe(true);
  });
  it('respects prefers-reduced-motion for its animations', () => {
    expect(css.replace(/\s+/g, '')).toContain('@media(prefers-reduced-motion:reduce)');
    expect(css.replace(/\s+/g, '')).toMatch(/\.kl-hero__slide,\.kl-drawer\{animation:none;?\}/);
  });
});
