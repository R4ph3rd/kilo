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

describe('K-DSY-042, K-DSY-043 AI caption on a product card and an offer card', () => {
  const content = readFileSync(resolve(import.meta.dirname, 'content.css'), 'utf8').replace(
    /\s+/g,
    '',
  );
  it('takes no height from sm on both cards, so a mixed row keeps one picture-to-name gap', () => {
    expect(content).toMatch(
      /@media\(min-width:480px\)\{\.kl-pcard\.kl-aiimg__caption,\.kl-offer\.kl-aiimg__caption\{position:absolute;right:0;bottom:0;left:0;[^}]*background:var\(--surface\)/,
    );
  });
  it('has the offer picture box as its positioning parent, so the strip sits on the photo', () => {
    expect(css.replace(/\s+/g, '')).toMatch(/\.kl-offer__media\{position:relative;?\}/);
  });
  it('stays visible', () => {
    for (const rule of content.match(/[^{}]*kl-aiimg__caption[^{}]*\{[^}]*\}/g) ?? []) {
      expect(rule).not.toMatch(/display:none|visibility:hidden|opacity:0|clip(-path)?:/);
    }
  });
});

describe('K-DSY-041 follow-ups', () => {
  const flat = css.replace(/\s+/g, '');
  it('hero and intro headlines are fluid and break long words', () => {
    for (const size of ['display-hero', 'display-lg']) {
      expect(flat).toContain('font-size:clamp(var(--text-size-title),');
      expect(flat).toContain(`var(--text-size-${size}))`);
    }
    expect(flat).toMatch(/\.kl-intro__lead\{[^}]*overflow-wrap:anywhere;hyphens:auto/);
  });
  it('the logo is bounded by tokens and never cropped', () => {
    expect(flat).toMatch(/\.kl-sh__logo--imgimg\{[^}]*max-height:var\(--size-logo-h\)/);
    expect(flat).toMatch(/\.kl-sh__logo--imgimg\{[^}]*object-fit:contain/);
  });
  it('offers in a grid share their row tracks', () => {
    expect(flat).toMatch(/\.kl-grid>\.kl-offer\{[^}]*grid-template-rows:subgrid;grid-row:span3/);
  });
});
