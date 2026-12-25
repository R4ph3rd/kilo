import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrderSummary } from './OrderSummary';

const text = (el: Element | null) => el?.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('OrderSummary', () => {
  it('weighed lines are marked estimated, total too', () => {
    const { container } = render(
      <OrderSummary
        total={4_200_000}
        slot="mardi à 10:30"
        lines={[
          { id: 'a', name: 'Lentilles', quantity: '500 g', estimated: true, total: 3_000_000 },
          { id: 'b', name: 'Savon', quantity: '1 pièce', total: 1_200_000 },
        ]}
      />,
    );
    expect(screen.getByRole('region', { name: 'Votre commande' })).toBeInTheDocument();
    expect(screen.getByText('500 g (estimé)')).toBeInTheDocument();
    expect(screen.getByText('1 pièce')).toBeInTheDocument();
    expect(screen.getByText('Total estimé TTC')).toBeInTheDocument();
    expect(text(container.querySelector('output'))).toBe('≈ 4,20 €');
    expect(screen.getByText('mardi à 10:30')).toBeInTheDocument();
  });
  it('exact total without weighed lines and without slot', () => {
    const { container } = render(
      <OrderSummary
        total={1_200_000}
        lines={[{ id: 'b', name: 'S', quantity: '1', total: 1_200_000 }]}
      />,
    );
    expect(text(container.querySelector('output'))).toBe('1,20 €');
    expect(screen.queryByText(/poids réel/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Retrait/)).not.toBeInTheDocument();
  });
  it('rejects floats', () => {
    expect(() => render(<OrderSummary total={1.5} lines={[]} />)).toThrow(/micro-euros/);
  });
});
