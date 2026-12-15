import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from './tokens.json';
import {
  colorTokens,
  cssVar,
  radiusTokens,
  shadowTokens,
  sizeTokens,
  spacingTokens,
  typeStyles,
} from './tokens';

const css = readFileSync(resolve(import.meta.dirname, 'tokens.css'), 'utf8');
const names = (a: { name: string }[]) => a.map((x) => x.name);

describe('tokens', () => {
  it('typed names match tokens.json', () => {
    expect([...colorTokens]).toEqual(names(tokens.color.tokens));
    expect([...spacingTokens]).toEqual(names(tokens.spacing.tokens));
    expect([...radiusTokens]).toEqual(names(tokens.radius.tokens));
    expect([...shadowTokens]).toEqual(names(tokens.shadow.tokens));
    expect([...sizeTokens]).toEqual(names(tokens.size.tokens));
    expect([...typeStyles]).toEqual(tokens.type.groups.flatMap((g) => g.styles.map((s) => s.name)));
  });
  it('every token is declared as a CSS custom property', () => {
    for (const n of [
      ...colorTokens,
      ...spacingTokens,
      ...radiusTokens,
      ...shadowTokens,
      ...sizeTokens,
    ]) {
      expect(css, n).toContain(`--${n}:`);
    }
    for (const n of typeStyles) expect(css, n).toContain(`--text-${n}:`);
  });
  it('colours exist in both themes', () => {
    expect(css).toContain('[data-theme="dark"]');
    for (const c of tokens.color.tokens) {
      expect(c.value.light).toBeTruthy();
      expect(c.value.dark).toBeTruthy();
    }
  });
  it('font urls resolve to ../fonts/', () => {
    expect(css).not.toMatch(/url\("fonts\//);
    expect(css).toContain('url("../fonts/BricolageGrotesque-SemiCondensed.woff2")');
    expect(css).toContain('url("../fonts/Figtree-Variable.woff2")');
    for (const f of ['BricolageGrotesque-SemiCondensed.woff2', 'Figtree-Variable.woff2']) {
      expect(() => readFileSync(resolve(import.meta.dirname, `../fonts/${f}`))).not.toThrow();
    }
  });
  it('touch target tokens respect the 48px minimum', () => {
    const touch = tokens.size.tokens.find((t) => t.name === 'size-touch');
    expect(touch?.value).toBe('48px');
  });
  it('cssVar builds a var() reference', () => {
    expect(cssVar('space-3')).toBe('var(--space-3)');
  });
});
