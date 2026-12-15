import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PriceReviewCard } from './PriceReviewCard';

const props = {
  product: 'Tomates cœur de bœuf',
  cause: 'Réception du 15/12',
  costChange: '+8 %',
  oldPrice: 3_650_000,
  newPrice: 3_950_000,
};
describe('PriceReviewCard', () => {
  it('shows old and proposed prices and the cost change', () => {
    render(<PriceReviewCard {...props} />);
    expect(screen.getByText('Coût +8 %')).toBeInTheDocument();
    expect(screen.getByText('3,65 €')).toBeInTheDocument();
    expect(screen.getByText('3,95 €/kg')).toBeInTheDocument();
    expect(screen.getByText('Réception du 15/12')).toBeInTheDocument();
  });
  it('fires accept, adjust and ignore', async () => {
    const onAccept = vi.fn();
    const onAdjust = vi.fn();
    const onIgnore = vi.fn();
    render(
      <PriceReviewCard {...props} onAccept={onAccept} onAdjust={onAdjust} onIgnore={onIgnore} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Accepter' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ajuster' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ignorer' }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onAdjust).toHaveBeenCalledTimes(1);
    expect(onIgnore).toHaveBeenCalledTimes(1);
  });
});
