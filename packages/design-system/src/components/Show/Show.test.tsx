import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import tokens from '../../tokens/tokens.json';
import { Show } from './Show';

const css = readFileSync(
  resolve(import.meta.dirname, '../../styles/storefront.css'),
  'utf8',
).replace(/\s+/g, '');

describe('Show', () => {
  it('adds the breakpoint classes', () => {
    render(
      <Show above="md" data-testid="a">
        x
      </Show>,
    );
    render(
      <Show below="lg" data-testid="b">
        y
      </Show>,
    );
    expect(screen.getByTestId('a')).toHaveClass('kl-show', 'kl-show--above-md');
    expect(screen.getByTestId('b')).toHaveClass('kl-show--below-lg');
  });
  it('every breakpoint has above and below rules whose width matches the token', () => {
    for (const bp of tokens.breakpoint.tokens) {
      const n = bp.name.replace('bp-', '');
      const px = Number.parseInt(bp.value, 10);
      expect(css, bp.name).toContain(
        `@media(max-width:${px - 1}px){.kl-show--above-${n}{display:none;}}`,
      );
      expect(css, bp.name).toContain(
        `@media(min-width:${px}px){.kl-show--below-${n}{display:none;}}`,
      );
    }
  });
});
