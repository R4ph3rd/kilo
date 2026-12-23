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
  it('the aside page is one screen tall and never scrolls as a whole', () => {
    const page = kilo.match(/^\.kl-page--aside\{[^}]*\}/m)?.[0] ?? '';
    expect(page).toContain('height:100dvh');
    expect(page).toContain('overflow:clip');
    expect(page).toContain('minmax(0,1fr)');
    expect(kilo).toMatch(/\.kl-page--aside \.kl-nav\{[^}]*min-height:0;overflow-y:auto/);
    expect(kilo).toContain('min-height:100dvh');
  });
  it('compacts the nav under the height breakpoint token, keeping touch targets', () => {
    const tokens = readFileSync(resolve(import.meta.dirname, '../tokens/tokens.css'), 'utf8');
    const bp = tokens.match(/--size-nav-compact-h: (\d+px);/)?.[1];
    expect(bp).toBeTruthy();
    const media = kilo.match(new RegExp(`@media \\(max-height:${bp}\\)\\{.*`))?.[0] ?? '';
    expect(media).toContain('.kl-nav button{min-height:var(--size-touch)');
  });
});
