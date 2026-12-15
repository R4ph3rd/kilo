import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DlcBadge } from './DlcBadge';

describe('DlcBadge', () => {
  it('past date: danger "Dépassée"', () => {
    render(<DlcBadge days={-1} date="14/12" />);
    expect(screen.getByText('Dépassée · 14/12')).toHaveClass('kl-tone-danger');
  });
  it('escalates to citrus J-n within the threshold (default 3, inclusive)', () => {
    render(<DlcBadge days={3} date="18/12" />);
    expect(screen.getByText('J-3 · 18/12')).toHaveClass('kl-tone-citrus');
  });
  it('same day is J-0 citrus', () => {
    render(<DlcBadge days={0} date="15/12" />);
    expect(screen.getByText('J-0 · 15/12')).toHaveClass('kl-tone-citrus');
  });
  it('beyond the threshold: neutral date only', () => {
    render(<DlcBadge days={4} date="19/12" />);
    expect(screen.getByText('19/12')).toHaveClass('kl-tone-neutral');
  });
  it('threshold is configurable', () => {
    render(<DlcBadge days={6} date="21/12" threshold={7} />);
    expect(screen.getByText('J-6 · 21/12')).toHaveClass('kl-tone-citrus');
  });
});
