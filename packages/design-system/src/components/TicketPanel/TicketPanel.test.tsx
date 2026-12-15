import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TicketPanel } from './TicketPanel';

const lines = [
  { id: 'a', name: 'Lentilles vertes', detail: '0,742 kg × 6,30 €/kg', total: 4_670_000 },
  { id: 'b', name: 'Savon d’Alep', detail: '2 × 4,90 €', total: 9_800_000 },
];
describe('TicketPanel', () => {
  it('sums the lines into the total and the pay button', () => {
    render(<TicketPanel number="0148" lines={lines} />);
    expect(screen.getByRole('complementary', { name: 'Ticket en cours' })).toBeInTheDocument();
    expect(screen.getByText('Ticket 0148')).toBeInTheDocument();
    expect(screen.getByText('2 lignes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Encaisser 14,47\s€$/ })).toBeEnabled();
  });
  it('ignores voided lines and subtracts the discount', () => {
    render(
      <TicketPanel
        number="1"
        discount={1_500_000}
        lines={[...lines, { name: 'X', detail: 'd', total: 100_000_000, voided: true }]}
      />,
    );
    expect(screen.getByRole('button', { name: /^Encaisser 12,97\s€$/ })).toBeInTheDocument();
    expect(screen.getByText('−1,50 €')).toBeInTheDocument();
  });
  it('empty ticket: empty state and disabled actions', () => {
    render(<TicketPanel number="0150" />);
    expect(screen.getByText('Ticket vide')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Encaisser/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'En attente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remise' })).toBeDisabled();
  });
  it('fires pay, hold, discount and remove with index and id', async () => {
    const onPay = vi.fn();
    const onHold = vi.fn();
    const onDiscount = vi.fn();
    const onRemove = vi.fn();
    render(
      <TicketPanel
        number="1"
        lines={lines}
        onPay={onPay}
        onHold={onHold}
        onDiscount={onDiscount}
        onRemove={onRemove}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Encaisser/ }));
    await userEvent.click(screen.getByRole('button', { name: 'En attente' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remise' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler la ligne Savon d’Alep' }));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onDiscount).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(1, 'b');
  });
  it('does not leak the line id to the DOM', () => {
    const { container } = render(<TicketPanel number="1" lines={lines} />);
    expect(container.querySelector('#a')).toBeNull();
  });
  it('total equals the sum of the displayed line amounts', () => {
    const three = [
      { id: 'x', name: 'A', detail: 'd', total: 1_010_000 },
      { id: 'y', name: 'B', detail: 'd', total: 2_680_000 },
      { id: 'z', name: 'C', detail: 'd', total: 150_000 },
    ];
    render(<TicketPanel number="9" lines={three} />);
    // 1,01 + 2,68 + 0,15 = 3,84
    expect(screen.getByRole('button', { name: /^Encaisser 3,84\s€$/ })).toBeInTheDocument();
    expect(screen.getByText('Total').nextElementSibling).toHaveTextContent(/^3,84\s€$/);
  });
  it('total equals the sum of displayed lines for unaligned inputs, in production', () => {
    vi.stubEnv('PROD', true);
    try {
      const unaligned = [
        { name: 'A', detail: 'd', total: 1_005_000 },
        { name: 'B', detail: 'd', total: 2_675_000 },
        { name: 'C', detail: 'd', total: 145_000 },
      ];
      render(<TicketPanel number="9" lines={unaligned} />);
      // 1,01 + 2,68 + 0,15 = 3,84
      expect(screen.getByText('Total').nextElementSibling).toHaveTextContent(/^3,84\s€$/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
