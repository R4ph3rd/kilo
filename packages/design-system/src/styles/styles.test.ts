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
