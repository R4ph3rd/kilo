import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const kilo = readFileSync(resolve(import.meta.dirname, 'kilo.css'), 'utf8');
const index = readFileSync(resolve(import.meta.dirname, '../index.css'), 'utf8');

describe('styles', () => {
  it('does not leak the preview harness body padding into apps', () => {
    const body = kilo.match(/^body\{[^}]*\}/m)?.[0] ?? '';
    expect(body).toContain('margin:0');
    expect(body).not.toContain('padding');
  });
  it('keeps the row and stack utilities', () => {
    expect(kilo).toContain('.kl-row{');
    expect(kilo).toContain('.kl-stack{');
  });
  it('index.css pulls in tokens and component styles', () => {
    expect(index).toContain('./tokens/tokens.css');
    expect(index).toContain('./styles/kilo.css');
  });
  it('layout primitives use only token custom properties for visual values', () => {
    const layout = kilo.slice(kilo.indexOf('App layout primitives'));
    expect(layout).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(layout).not.toMatch(/(?<![\d.])(?!1px)\d+px/); // 1px hairline borders only
  });
  it('a wrap column wraps at word boundaries only, never inside a word (R-F5)', () => {
    const css = readFileSync(resolve(import.meta.dirname, 'kilo.css'), 'utf8');
    const rule = css.match(/\.kl-table td\.is-wrap[^{]*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toContain('white-space:normal');
    expect(rule).toContain('overflow-wrap:normal');
    expect(rule).toContain('word-break:normal');
  });
});

describe('content styles (K-DSY-038)', () => {
  const css = readFileSync(resolve(import.meta.dirname, 'content.css'), 'utf8');
  it('is imported by index.css and uses tokens only', () => {
    expect(index).toContain('./styles/content.css');
    const body = css.replace(/@media[^{]*\{/g, '{').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(body).not.toMatch(/\brgba?\(/);
    expect(body).not.toMatch(/(?<![\d.])(?!1px)\d+px/);
  });
});

describe('setup styles (K-DSY-044)', () => {
  const css = readFileSync(resolve(import.meta.dirname, 'setup.css'), 'utf8');
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  it('is imported by index.css and uses tokens only', () => {
    expect(index).toContain('./styles/setup.css');
    expect(body).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
    expect(body.replace(/\b[1-4]px\b/g, '')).not.toMatch(/\d+px/); // borders and focus ring only
  });
  it('keeps every hover under (hover: hover)', () => {
    expect(body.replace(/@media \(hover: hover\) \{[\s\S]*?\n\}\n/g, '')).not.toContain(':hover');
  });
});
