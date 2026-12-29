// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildTokenModel, createMatcher, parseColor, parseShadow } from '../lib/tokens.mjs';

const tokens = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../src/tokens/tokens.json'), 'utf8'),
);
const model = buildTokenModel(tokens);
const collection = (name) => model.collections.find((c) => c.name === name);

describe('tokens to Figma variables and styles', () => {
  it('makes one colour variable per token with Clair and Sombre modes and the usage', () => {
    const colours = collection('Couleurs');
    expect(colours.modes).toEqual(['Clair', 'Sombre']);
    expect(colours.variables).toHaveLength(tokens.color.tokens.length);
    const ink = colours.variables.find((v) => v.name === 'couleur/ink-muted');
    expect(ink.values).toEqual([parseColor('#55515f'), parseColor('#bfbacb')]);
    expect(ink.description).toBe(tokens.color.tokens.find((t) => t.name === 'ink-muted').usage);
  });

  it('splits touch targets from the other sizes and keeps every token', () => {
    const touch = collection('Cibles tactiles').variables.map((v) => v.token);
    expect(touch).toEqual(['size-touch', 'size-touch-lg', 'size-touch-xl']);
    expect(touch.length + collection('Tailles').variables.length).toBe(tokens.size.tokens.length);
    expect(collection('Espacements').variables).toHaveLength(tokens.spacing.tokens.length);
    expect(collection('Rayons').variables).toHaveLength(tokens.radius.tokens.length);
    expect(collection('Points de rupture').variables).toHaveLength(tokens.breakpoint.tokens.length);
  });

  it('turns non pixel sizes into numbers and says so', () => {
    const ratio = collection('Tailles').variables.find((v) => v.token === 'size-camera-ratio');
    expect(ratio.values).toEqual([1.3333]);
    expect(ratio.description).toContain('4 / 3');
  });

  it('makes one text style per type style, one effect style per shadow, one grid per breakpoint', () => {
    const count = tokens.type.groups.reduce((a, g) => a + g.styles.length, 0);
    expect(model.textStyles).toHaveLength(count);
    expect(model.textStyles.find((s) => s.token === 'overline').letterSpacing).toBe(4);
    expect(model.effectStyles).toHaveLength(tokens.shadow.tokens.length);
    expect(model.gridStyles.map((g) => g.width)).toEqual([480, 768, 1024, 1280]);
  });

  it('gives Figma-safe variable names', () => {
    for (const c of model.collections)
      for (const v of c.variables) expect(v.name).not.toMatch(/[.{}]/);
  });
});

describe('value to token matcher', () => {
  const m = createMatcher(tokens);

  it('needs both the light and the dark value to agree', () => {
    expect(m.color('rgb(250, 248, 243)', 'rgb(16, 12, 26)')).toBe('bg');
    expect(m.color('rgb(250, 248, 243)', 'rgb(11, 5, 29)')).toBe('ink-inverse');
    expect(m.color('rgb(250, 248, 243)', 'rgb(1, 2, 3)')).toBeNull();
    expect(m.color('rgb(1, 2, 3)', 'rgb(1, 2, 3)')).toBeNull();
  });

  it('breaks ties between equal tokens with the role of the paint', () => {
    const light = 'rgb(11, 5, 29)';
    const dark = 'rgb(247, 245, 240)';
    expect(m.color(light, dark, 'text')).toBe('ink');
    expect(m.color(light, dark, 'fill')).toBe('surface-inverse');
  });

  it('reads alpha and color(srgb) syntax', () => {
    expect(m.color('rgba(11, 5, 29, 0.55)', 'rgba(0, 0, 0, 0.65)')).toBe('scrim');
    expect(parseColor('color(srgb 1 0 0 / 0.5)')).toEqual([1, 0, 0, 0.5]);
    expect(parseColor('transparent')).toEqual([0, 0, 0, 0]);
  });

  it('matches spacing, radius, size and shadow', () => {
    expect(m.space(12)).toBe('space-3');
    expect(m.space(6)).toBeNull();
    expect(m.radius(999)).toBe('radius-pill');
    expect(m.radius(16)).toBe('radius-md');
    expect(m.size(48, 'height')).toBe('size-touch');
    expect(m.size(176, 'width')).toBe('size-tile-w');
    expect(m.size(176, 'height')).toBeNull();
    const computed = 'rgba(11, 5, 29, 0.06) 0px 1px 2px 0px, rgba(11, 5, 29, 0.08) 0px 1px 3px 0px';
    expect(m.shadow(computed)).toBe('shadow-card');
    expect(parseShadow('rgb(0, 0, 0) 0px 0px 0px 1px inset')[0].inset).toBe(true);
  });

  it('matches a text style only on family, size, weight and line height', () => {
    const body = { family: 'Figtree', size: 16, weight: 400, lineHeight: 24, letterSpacing: 0 };
    expect(m.textStyle(body)).toBe('Text/body');
    expect(m.textStyle({ ...body, weight: 700 })).toBeNull();
    expect(m.textStyle({ ...body, lineHeight: 26 })).toBeNull();
  });
});
