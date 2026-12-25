import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccountOrdersList, type AccountOrder } from './AccountOrdersList';

const orders: AccountOrder[] = [
  {
    id: '1',
    number: 'K-4821',
    placedAt: '25/12/2026',
    slot: 'mar. 10:30',
    total: 1_000_000,
    estimated: true,
    status: 'ready',
  },
  { id: '2', number: 'K-4790', placedAt: '18/12/2026', total: 2_000_000, status: 'cancelled' },
];

describe('AccountOrdersList', () => {
  it('lists orders with status chips and opens one', async () => {
    const onOpen = vi.fn();
    render(<AccountOrdersList orders={orders} onOpen={onOpen} />);
    expect(screen.getByRole('list', { name: 'Mes commandes' })).toBeInTheDocument();
    expect(screen.getByText('Prête')).toBeInTheDocument();
    expect(screen.getByText('Annulée')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /K-4821/ }));
    expect(onOpen).toHaveBeenCalledWith('1');
  });
  it('without onOpen there is no button', () => {
    render(<AccountOrdersList orders={orders} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('empty state', () => {
    render(<AccountOrdersList orders={[]} />);
    expect(screen.getByRole('heading', { name: 'Aucune commande' })).toBeInTheDocument();
  });
});
