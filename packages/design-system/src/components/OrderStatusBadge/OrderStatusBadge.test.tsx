import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrderStatusBadge } from './OrderStatusBadge';

describe('OrderStatusBadge', () => {
  it.each([
    ['placed', 'Reçue', 'info'],
    ['accepted', 'Acceptée', 'lilac'],
    ['ready', 'Prête', 'leaf'],
    ['collected', 'Retirée', 'neutral'],
    ['cancelled', 'Annulée', 'danger'],
  ] as const)('%s: word, icon and tone', (status, word, tone) => {
    render(<OrderStatusBadge status={status} />);
    const badge = screen.getByText(word);
    expect(badge).toHaveClass('kl-tone-' + tone);
    expect(badge.querySelector('svg')).not.toBeNull();
  });
  it('accepts a translated label', () => {
    render(<OrderStatusBadge status="ready" label="Ready" />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });
});
