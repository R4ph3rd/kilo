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
  it('says « 1 ligne » in the singular and « N lignes » otherwise', () => {
    const one = [{ name: 'Riz', detail: '1 × 4,00 €', total: 4_000_000 }];
    const { unmount } = render(<TicketPanel number="9" lines={one} />);
    expect(screen.getByText('1 ligne')).toBeInTheDocument();
    unmount();
    render(<TicketPanel number="9" lines={[]} />);
    expect(screen.getByText('0 ligne')).toBeInTheDocument();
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
  it('F6: hides a discount line that rounds to 0,00 €', () => {
    const { container } = render(<TicketPanel number="1" lines={lines} discount={4_999} />);
    expect(container.querySelector('.kl-ticket__row')).toBeNull();
    expect(screen.queryByText(/−0,00/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Encaisser 14,47\s€$/ })).toBeInTheDocument();
  });
  it('shows a discount of exactly half a cent (rounds to 0,01 €)', () => {
    render(<TicketPanel number="1" lines={lines} discount={5_000} />);
    expect(screen.getByText('−0,01 €')).toBeInTheDocument();
  });
  it('shows the ticket number in the header slot', () => {
    render(<TicketPanel number="0148" ticketNumber="2026-000123" lines={lines} />);
    expect(screen.getByText(/N° 2026-000123/)).toBeInTheDocument();
    expect(screen.getByText('Ticket 0148')).toBeInTheDocument();
  });
  it('a cancelled line is shown struck and left out of the total and the count', () => {
    const { container } = render(
      <TicketPanel
        number="1"
        lines={[
          ...lines,
          { name: 'Œufs x6', detail: '1 × 3,20 €', total: 3_200_000, voided: true },
        ]}
      />,
    );
    expect(container.querySelectorAll('.kl-line.is-void')).toHaveLength(1);
    expect(screen.getByText('2 lignes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Encaisser 14,47\s€$/ })).toBeInTheDocument();
  });
  it('renders line discount, tare, net weight and origin on bulk lines', () => {
    render(
      <TicketPanel
        number="1"
        lines={[
          {
            name: 'Lentilles vertes',
            detail: '0,742 kg × 6,30 €/kg',
            total: 4_170_000,
            discount: 500_000,
            tare: '0,412',
            net: '0,742',
            origin: 'France',
          },
        ]}
      />,
    );
    expect(screen.getByText(/Tare 0,412 kg · Net 0,742 kg · Origine : France/)).toBeInTheDocument();
    expect(screen.getByText('Remise −0,50 €')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Encaisser 4,17\s€$/ })).toBeInTheDocument();
  });
  it('selects a line by id and shows its actions', async () => {
    const onSelectLine = vi.fn();
    render(
      <TicketPanel
        number="1"
        selectedLineId="b"
        onSelectLine={onSelectLine}
        lines={[
          { id: 'a', name: 'Riz', detail: 'd', total: 1_000_000 },
          {
            id: 'b',
            name: 'Lentilles',
            detail: 'd',
            total: 2_000_000,
            actions: <span>Remise ligne</span>,
          },
          { name: 'Orpheline', detail: 'd', total: 3_000_000 },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: /Lentilles/, pressed: true })).toBeInTheDocument();
    expect(screen.getByText('Remise ligne')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Riz/, pressed: false }));
    expect(onSelectLine).toHaveBeenCalledWith('a');
    expect(
      screen.queryByRole('button', { name: /Orpheline/, pressed: false }),
    ).not.toBeInTheDocument();
  });
  it('without onSelectLine lines are not selectable', () => {
    render(
      <TicketPanel number="1" lines={[{ id: 'a', name: 'Riz', detail: 'd', total: 1_000_000 }]} />,
    );
    expect(screen.queryByRole('button', { pressed: false })).not.toBeInTheDocument();
  });
});
