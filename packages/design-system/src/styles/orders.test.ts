import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../tokens/tokens.json';

const css = readFileSync(resolve(import.meta.dirname, 'orders.css'), 'utf8');
const index = readFileSync(resolve(import.meta.dirname, '../index.css'), 'utf8');

describe('order styles', () => {
  it('index.css pulls the order styles in', () => {
    expect(index).toContain('./styles/orders.css');
  });
  it('uses no hex colour, rgb() or pixel value (except hairlines and breakpoints)', () => {
    const body = css
      .replace(/@media[^{]*\{/g, '{')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/border[^:]*: (1\.5|2)px[^;]*;/g, ''); // control borders, as kilo.css
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(body).not.toMatch(/\brgba?\(/);
    expect(body).not.toMatch(/(?<![\d.])(?!1px)\d+px/);
  });
  it('media query widths are breakpoint tokens minus one', () => {
    const allowed = tokens.breakpoint.tokens.map((t) => Number.parseInt(t.value, 10) - 1);
    for (const m of css.matchAll(/\(max-width: (\d+)px\)/g)) {
      expect(allowed).toContain(Number(m[1]));
    }
  });
  it('stops the spinner under reduced motion', () => {
    expect(css.replace(/\s+/g, '')).toContain(
      '@media(prefers-reduced-motion:reduce){.kl-btn.is-loading.kl-icon{animation:none;}}',
    );
  });
});
