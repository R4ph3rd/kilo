import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Grid } from './Grid';

describe('Grid', () => {
  it('fixed columns and gap', () => {
    render(
      <Grid data-testid="g" columns={3} gap={4}>
        x
      </Grid>,
    );
    const el = screen.getByTestId('g');
    expect(el).toHaveClass('kl-grid');
    expect(el.style.getPropertyValue('--kl-cols')).toBe('3');
    expect(el.style.getPropertyValue('--kl-gap')).toBe('var(--space-4)');
  });
  it('auto-fill with a size token minimum', () => {
    render(
      <Grid data-testid="g" min="size-touch-xl">
        x
      </Grid>,
    );
    const el = screen.getByTestId('g');
    expect(el.style.getPropertyValue('--kl-cols')).toBe('auto-fill');
    expect(el.style.getPropertyValue('--kl-min')).toBe('var(--size-touch-xl)');
  });
  it('defaults to a single column', () => {
    render(<Grid data-testid="g">x</Grid>);
    expect(screen.getByTestId('g').style.getPropertyValue('--kl-cols')).toBe('1');
  });
});
