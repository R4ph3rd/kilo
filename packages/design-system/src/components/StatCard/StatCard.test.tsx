import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatCard } from './StatCard';

describe('StatCard', () => {
  it('renders label, value and detail', () => {
    render(<StatCard tone="leaf" label="Ventes du jour" value="1 451 €" detail="86 tickets" />);
    expect(screen.getByText('Ventes du jour')).toBeInTheDocument();
    expect(screen.getByText('1 451 €')).toBeInTheDocument();
    expect(screen.getByText('86 tickets')).toBeInTheDocument();
  });
  it('is neutral by default and omits the empty detail', () => {
    const { container } = render(<StatCard label="L" value="4" />);
    expect(container.firstChild).toHaveClass('kl-tone-neutral');
    expect(container.querySelector('small')).toBeNull();
  });
});
