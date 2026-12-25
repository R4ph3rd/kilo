import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  FONT_ALLOWLIST,
  OVERRIDABLE_VARIABLES,
  THEME_PRESETS,
  themeCss,
  themeVariables,
  validateTheme,
} from './index';

const path = (p: string) => resolve(import.meta.dirname, '..', p);
const read = (p: string) => readFileSync(path(p), 'utf8');
const fontsCss = read('styles/fonts.css');
const tokensCss = read('tokens/tokens.css');

const codes = (theme: unknown) => validateTheme(theme).map((e) => `${e.field}:${e.code}`);

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });
});

describe('validateTheme', () => {
  it('accepts an empty theme and every preset', () => {
    expect(validateTheme({})).toEqual([]);
    for (const [id, p] of Object.entries(THEME_PRESETS)) {
      expect(validateTheme(p.theme), id).toEqual([]);
    }
  });
  it('rejects a non object', () => {
    for (const bad of [null, 'x', 3, []]) expect(codes(bad)).toEqual([':not-an-object']);
  });
  it('locks everything outside the contract', () => {
    expect(codes({ '--ink': '#000000', spacing: 2 })).toEqual([
      '--ink:unknown-field',
      'spacing:unknown-field',
    ]);
  });
  it('rejects colours that are not #rrggbb, including CSS injection', () => {
    expect(codes({ brand: 'red', accent: '#fff;}body{display:none' })).toEqual([
      'brand:invalid-color',
      'accent:invalid-color',
    ]);
  });
  it('rejects fonts outside the allowlist and unknown radius scales', () => {
    expect(codes({ headingFont: 'comic', bodyFont: 'bricolage', radius: '40px' })).toEqual([
      'radius:invalid-choice',
      'headingFont:invalid-choice',
      'bodyFont:invalid-choice',
    ]);
  });
  it('requires AA text on brand and accent', () => {
    expect(codes({ brand: '#6b3f1d', onBrand: '#000000' })).toEqual(['onBrand:contrast']);
    expect(codes({ onBrand: '#000000' })).toEqual(['onBrand:contrast']);
    expect(codes({ accent: '#1f4d2b' })).toEqual(['accent:contrast']);
    const [error] = validateTheme({ accent: '#1f4d2b' });
    expect(error?.required).toBe(4.5);
    expect(error?.ratio).toBeLessThan(4.5);
    expect(error?.message).toContain('contraste');
  });
  it('requires the brand button to stand out from the page', () => {
    expect(codes({ brand: '#ffe9a8' })).toEqual(['brand:contrast']);
  });
  it('requires a tint light enough for the text on it', () => {
    expect(codes({ surfaceTint: '#8a8a8a' })).toContain('surfaceTint:contrast');
  });
});

describe('themeVariables and themeCss', () => {
  it('writes only the overridable variables', () => {
    for (const p of Object.values(THEME_PRESETS)) {
      const { colors, shape } = themeVariables(p.theme);
      for (const name of [...Object.keys(colors), ...Object.keys(shape)]) {
        expect(OVERRIDABLE_VARIABLES).toContain(name);
      }
    }
  });
  it('every overridable variable is a declared token', () => {
    for (const name of OVERRIDABLE_VARIABLES) expect(tokensCss, name).toContain(`${name}:`);
  });
  it('derives readable text on brand and on the promo ground for any accepted accent', () => {
    for (const accent of ['#ffd166', '#c9e0a8', '#ffffff', '#a0a0ff', '#ff8080']) {
      const { colors } = themeVariables({ accent, brand: '#2f5233' });
      expect(contrastRatio(colors['--on-brand']!, colors['--brand']!)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(colors['--blush-ink']!, colors['--blush-soft']!),
        accent,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('keeps colours off the dark theme and applies shape to both', () => {
    const css = themeCss(THEME_PRESETS.primeur.theme);
    expect(css).toContain("html:root:not([data-theme='dark'])");
    expect(css).toMatch(/html:root \{\n {2}--radius-xs/);
    expect(themeCss({})).toBe('');
  });
  it('refuses to apply an invalid theme', () => {
    expect(() => themeCss({ accent: '#000000' })).toThrow(/contraste/);
  });
  it('a default theme leaves the primary button identical to ink', () => {
    expect(tokensCss).toContain('--brand: #0b051d;');
    expect(read('styles/kilo.css')).toContain(
      '.kl-btn--primary{background:var(--brand);color:var(--on-brand)}',
    );
  });
});

describe('bundled fonts', () => {
  const families = Object.values(FONT_ALLOWLIST).map((f) => f.label);
  it('allows at most 6 families', () => {
    expect(families.length).toBeLessThanOrEqual(6);
  });
  it('ships latin and latin-ext woff2 files and an OFL licence for each', () => {
    const faces = [...`${tokensCss}\n${fontsCss}`.matchAll(/@font-face \{[^}]*\}/g)].map(
      (m) => m[0],
    );
    for (const family of families) {
      const own = faces.filter((f) => new RegExp(`font-family: ["']${family}["']`).test(f));
      expect(own, family).toHaveLength(2);
      for (const face of own) {
        const file = face.match(/url\(["']\.\.\/([^"']+\.woff2)["']\)/)?.[1] as string;
        expect(existsSync(path(file)), file).toBe(true);
      }
      const licence = `fonts/licenses/${family.replace(/ /g, '')}-OFL.txt`;
      expect(read(licence), licence).toContain('SIL Open Font License');
    }
  });
  it('loads no font from the network', () => {
    expect(`${fontsCss}${tokensCss}`).not.toMatch(/url\(["']?https?:|@import/);
  });
});
