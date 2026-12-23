import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Stack } from './Stack';

describe('Stack', () => {
  it('renders children in a vertical flow', () => {
    render(
      <Stack data-testid="s">
        <span>a</span>
        <span>b</span>
      </Stack>,
    );
    expect(screen.getByTestId('s')).toHaveClass('kl-stack-l');
    expect(screen.getByTestId('s').children).toHaveLength(2);
  });
  it('maps gap to a spacing token custom property', () => {
    render(
      <Stack gap={4} data-testid="s">
        x
      </Stack>,
    );
    expect(screen.getByTestId('s').style.getPropertyValue('--kl-gap')).toBe('var(--space-4)');
  });
  it('sets no inline style by default', () => {
    render(<Stack data-testid="s">x</Stack>);
    expect(screen.getByTestId('s')).not.toHaveAttribute('style');
  });
  it('maps maxWidth to a size token custom property', () => {
    render(
      <Stack maxWidth="size-form-w" data-testid="s">
        x
      </Stack>,
    );
    expect(screen.getByTestId('s').style.getPropertyValue('--kl-max')).toBe('var(--size-form-w)');
  });
});
