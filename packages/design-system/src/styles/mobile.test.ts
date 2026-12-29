import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../tokens/tokens.json';

const css = readFileSync(resolve(import.meta.dirname, 'mobile.css'), 'utf8');
const index = readFileSync(resolve(import.meta.dirname, '../index.css'), 'utf8');
const bpMd = Number.parseInt(tokens.breakpoint.tokens.find((t) => t.name === 'bp-md')!.value, 10);
// Prettier owns the layout of the file: compare without insignificant whitespace.
const flat = css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s*([{}:;,>])\s*/g, '$1')
  .replace(/;\}/g, '}');
const narrow = flat.slice(flat.indexOf('@media (max-width'));

describe('mobile styles', () => {
  it('is pulled in after the other component styles', () => {
    expect(index.indexOf('./styles/mobile.css')).toBeGreaterThan(
      index.indexOf('./styles/orders.css'),
    );
  });
  it('uses no hex colour, no rgb() and no pixel value beyond hairlines and the breakpoint', () => {
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '{');
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(body).not.toMatch(/\brgba?\(/);
    expect(body).not.toMatch(/(?<![\d.])(?!1px)\d+px/);
  });
  it('switches the shell below bp-md only', () => {
    expect([...css.matchAll(/\(max-width: (\d+)px\)/g)].map((m) => Number(m[1]))).toEqual([
      bpMd - 1,
    ]);
    expect(css).not.toContain('min-width: 768px');
  });
  it('turns the rail into a sticky bottom bar with touch targets, hidden for one section', () => {
    expect(narrow).toMatch(/\.kl-page__nav[^{]*\{order:3;position:sticky;bottom:0/);
    expect(narrow).toMatch(/min-height:var\(--size-touch-lg\)/);
    expect(narrow).toMatch(/\.kl-nav--single[^{]*\{display:none\}/);
  });
  it('keeps fields, segmented controls, steps and grids inside their container', () => {
    expect(narrow).toContain('.kl-seg{flex-wrap:wrap;max-width:100%');
    expect(narrow).toContain('.kl-field,.kl-input,.kl-search{min-width:0;max-width:100%}');
    expect(narrow).toContain('minmax(min(var(--kl-min,0rem),100%),1fr)');
    expect(narrow).toContain('.kl-steps li{min-width:var(--size-touch-xl);flex-direction:column');
  });
  it('stops the scan line under reduced motion', () => {
    expect(flat).toMatch(/prefers-reduced-motion:reduce\)\{[^}]*animation:none/);
  });
});
