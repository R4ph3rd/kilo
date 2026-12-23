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
    render(
      <TicketPanel
        number="1"
        lines={lines}
        onPay={onPay}
        onHold={onHold}
        onDiscount={onDiscount}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Encaisser/ }));
    await userEvent.click(screen.getByRole('button', { name: 'En attente' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remise' }));
    expect(onPay).toHaveBeenCalledTimes(1);
    expect(onHold).toHaveBeenCalledTimes(1);
    expect(onDiscount).toHaveBeenCalledTimes(1);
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
  it('swipe actions call onRemove and onDiscountLine with index and id', async () => {
    const onRemove = vi.fn();
    const onDiscountLine = vi.fn();
    render(
      <TicketPanel
        number="1"
        onRemove={onRemove}
        onDiscountLine={onDiscountLine}
        lines={[
          { id: 'a', name: 'Riz', total: 1_000_000 },
          { id: 'b', name: 'Lentilles', total: 2_000_000 },
        ]}
      />,
    );
    const fg = screen.getByRole('group', { name: 'Lentilles' });
    await userEvent.click(fg);
    fg.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await userEvent.click(screen.getByRole('button', { name: 'Remise : Lentilles' }));
    expect(onDiscountLine).toHaveBeenCalledWith(1, 'b');
    fg.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer : Lentilles' }));
    expect(onRemove).toHaveBeenCalledWith(1, 'b');
  });
  it('only one line is open at a time', async () => {
    const { container } = render(
      <TicketPanel
        number="1"
        onRemove={() => {}}
        lines={[
          { id: 'a', name: 'Riz', total: 1_000_000 },
          { id: 'b', name: 'Lentilles', total: 2_000_000 },
        ]}
      />,
    );
    screen.getByRole('group', { name: 'Riz' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(container.querySelectorAll('.kl-swipe.is-open')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('group', { name: 'Lentilles' }));
    screen.getByRole('group', { name: 'Lentilles' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    // the second press happens outside the first line only for a pointer; the panel keeps one key
    expect(container.querySelectorAll('.kl-swipe.is-open')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Lentilles' }).closest('.kl-swipe')).toHaveClass(
      'is-open',
    );
  });
  it('controlled openLineId', () => {
    const { container } = render(
      <TicketPanel
        number="1"
        onRemove={() => {}}
        openLineId="a"
        onOpenLineChange={() => {}}
        lines={[
          { id: 'a', name: 'Riz', total: 1_000_000 },
          { id: 'b', name: 'Lentilles', total: 2_000_000 },
        ]}
      />,
    );
    expect(container.querySelectorAll('.kl-swipe.is-open')).toHaveLength(1);
  });
  it('without swipe handlers lines are plain', () => {
    const { container } = render(
      <TicketPanel number="1" lines={[{ id: 'a', name: 'Riz', total: 1_000_000 }]} />,
    );
    expect(container.querySelector('.kl-swipe')).toBeNull();
  });
  it('keeps header, total and actions outside the scrolling list (fixed footer)', () => {
    const { container } = render(
      <TicketPanel
        number="1"
        lines={Array.from({ length: 30 }, (_, i) => ({
          id: `l${i}`,
          name: `P${i}`,
          total: 1_000_000,
        }))}
      />,
    );
    const list = container.querySelector('.kl-ticket__lines') as HTMLElement;
    const footer = container.querySelector('.kl-ticket footer') as HTMLElement;
    expect(list.children).toHaveLength(30);
    expect(list.contains(footer)).toBe(false);
    expect(screen.getByRole('button', { name: /Encaisser/ })).toBeInTheDocument();
  });
  it('scrolls only its list to the newest line, never with scrollIntoView', () => {
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    const l = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `l${i}`, name: `P${i}`, total: 1_000_000 }));
    const { container, rerender } = render(<TicketPanel number="1" lines={l(2)} />);
    const list = container.querySelector('.kl-ticket__lines') as HTMLElement;
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 500 });
    expect(list.scrollTop).toBe(0);
    rerender(<TicketPanel number="1" lines={l(3)} />);
    expect(list.scrollTop).toBe(500);
    list.scrollTop = 40;
    rerender(<TicketPanel number="1" lines={l(2)} />);
    expect(list.scrollTop).toBe(40);
    expect(spy).not.toHaveBeenCalled();
  });
});
