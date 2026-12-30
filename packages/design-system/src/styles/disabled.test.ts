import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'kilo.css'), 'utf8');
const body = (selector: string) => {
  const line = css.split('\n').find((l) => l.startsWith(selector));
  return line?.slice(line.indexOf('{')) ?? '';
};

describe('disabled fields (R-G3)', () => {
  it.each([
    ['text, date and search fields', '.kl-input:has(input:disabled,'],
    ['unchecked box', '.kl-check input:disabled+.kl-check__box{'],
    ['checked box', '.kl-check input:checked:disabled+.kl-check__box{'],
  ])('%s: sunken ground', (_name, selector) => {
    expect(body(selector)).toContain('background:var(--surface-sunken)');
  });
  it('mutes the values, labels and check mark', () => {
    for (const selector of [
      '.kl-input:has(input:disabled,',
      '.kl-input input:disabled,',
      '.kl-check:has(input:disabled){',
      '.kl-check input:checked:disabled+',
    ]) {
      expect(body(selector)).toContain('color:var(--ink-muted)');
    }
  });
  it('covers text areas and selects', () => {
    const wrapper = body('.kl-input:has(input:disabled,select:disabled,textarea:disabled),');
    expect(wrapper).toContain('background:var(--surface-sunken)');
    const value = css.split('\n').find((l) => l.startsWith('.kl-input input:disabled,'));
    expect(value).toContain('.kl-input select:disabled');
    expect(value).toContain('.kl-input textarea:disabled');
    expect(value).toContain('color:var(--ink-muted)');
  });
  it('keeps the strike through for slots disabled by themselves', () => {
    const orders = readFileSync(resolve(import.meta.dirname, 'orders.css'), 'utf8');
    expect(orders).toMatch(/\.kl-slots__slot\[disabled\] \{\s*text-decoration: line-through;/);
    expect(orders).not.toMatch(/\.kl-slots__slot:disabled \{\s*text-decoration/);
  });
});
