import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Inline } from './Inline';

describe('Inline', () => {
  it('wraps and centres by default', () => {
    render(<Inline data-testid="i">x</Inline>);
    expect(screen.getByTestId('i')).toHaveClass('kl-inline');
    expect(screen.getByTestId('i')).not.toHaveClass('kl-inline--nowrap');
  });
  it('options map to modifier classes and gap token', () => {
    render(
      <Inline data-testid="i" wrap={false} align="start" justify="between" gap={2}>
        x
      </Inline>,
    );
    const el = screen.getByTestId('i');
    expect(el).toHaveClass('kl-inline--nowrap', 'kl-inline--start', 'kl-inline--between');
    expect(el.style.getPropertyValue('--kl-gap')).toBe('var(--space-2)');
  });
  it('justify end and center', () => {
    const { rerender } = render(
      <Inline data-testid="i" justify="end">
        x
      </Inline>,
    );
    expect(screen.getByTestId('i')).toHaveClass('kl-inline--endx');
    rerender(
      <Inline data-testid="i" justify="center">
        x
      </Inline>,
    );
    expect(screen.getByTestId('i')).toHaveClass('kl-inline--center');
  });
});
