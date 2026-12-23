import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RefundSelector, type RefundLine } from './RefundSelector';

const lines: RefundLine[] = [
  {
    id: 'l1',
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    unitAmount: 4_670_000,
    sold: 1,
    weighed: true,
  },
  { id: 'l2', name: 'Savon d’Alep', detail: '3 × 4,90 €', unitAmount: 4_900_000, sold: 3 },
  { id: 'l3', name: 'Œufs x6', detail: '1 × 3,20 €', unitAmount: 3_200_000, sold: 1, refunded: 1 },
];
describe('RefundSelector', () => {
  it('nothing selected: zero total and a disabled action', () => {
    render(<RefundSelector ticket="0148" lines={lines} />);
    expect(screen.getByRole('region', { name: 'Retour du ticket 0148' })).toBeInTheDocument();
    expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^0,00\s€$/);
    expect(screen.getByRole('button', { name: 'Sélectionnez des lignes' })).toBeDisabled();
  });
  it('weighed line is all or nothing (checkbox, no weight edit)', async () => {
    render(<RefundSelector ticket="0148" lines={lines} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Rembourser Lentilles vertes' }));
    expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^4,67\s€$/);
    expect(screen.getByRole('button', { name: /^Rembourser 4,67\s€$/ })).toBeEnabled();
  });
  it('piece line takes a quantity up to what is left', async () => {
    render(<RefundSelector ticket="0148" lines={lines} />);
    const plus = screen.getByRole('button', { name: 'Augmenter' });
    await userEvent.click(plus);
    await userEvent.click(plus);
    await userEvent.click(plus);
    await userEvent.click(plus);
    expect(screen.getByRole('group', { name: /Savon/ })).toHaveTextContent('3');
    expect(plus).toBeDisabled();
    expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^14,70\s€$/);
  });
  it('a line already fully refunded cannot be selected', () => {
    render(<RefundSelector ticket="0148" lines={lines} />);
    expect(screen.getByText('Déjà remboursée')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Rembourser Œufs x6' })).not.toBeInTheDocument();
  });
  it('partial earlier refund lowers the maximum', () => {
    render(
      <RefundSelector
        ticket="1"
        lines={[
          { id: 'a', name: 'Savon', detail: 'd', unitAmount: 4_900_000, sold: 3, refunded: 2 },
        ]}
      />,
    );
    // one left: a checkbox rather than a stepper
    expect(screen.getByRole('checkbox', { name: 'Rembourser Savon' })).toBeInTheDocument();
  });
  it('total is the sum of cent-rounded unit amounts times quantity', () => {
    render(
      <RefundSelector
        ticket="1"
        lines={[{ id: 'a', name: 'A', detail: 'd', unitAmount: 1_005_000, sold: 3 }]}
        defaultValue={{ a: 3 }}
      />,
    );
    // 1,01 x 3 = 3,03 (not 3,015 rounded to 3,02)
    expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^3,03\s€$/);
  });
  it('is controlled when value is set and reports changes and confirmation', async () => {
    const onChange = vi.fn();
    const onConfirm = vi.fn();
    render(
      <RefundSelector
        ticket="1"
        lines={lines}
        value={{ l2: 1 }}
        onChange={onChange}
        onConfirm={onConfirm}
      />,
    );
    await userEvent.click(screen.getByRole('checkbox', { name: 'Rembourser Lentilles vertes' }));
    expect(onChange).toHaveBeenCalledWith({ l2: 1, l1: 1 });
    await userEvent.click(screen.getByRole('button', { name: /^Rembourser 4,90\s€$/ }));
    expect(onConfirm).toHaveBeenCalledWith({ l2: 1 });
  });
  describe('amountOf', () => {
    const one: RefundLine[] = [
      { id: 'p', name: 'Savon', detail: 'd', unitAmount: 3_333_333, sold: 3 },
    ];
    const proRata = (_id: string, qty: number) =>
      Math.round((10_000_000 * qty) / 3 / 10_000) * 10_000;
    it('2 of 3 pieces paid 10,00 EUR show 6,67 EUR on the row, total and action', () => {
      render(<RefundSelector ticket="1" lines={one} amountOf={proRata} defaultValue={{ p: 2 }} />);
      expect(screen.getByRole('listitem').lastElementChild).toHaveTextContent(/^6,67\s€$/);
      expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^6,67\s€$/);
      expect(screen.getByRole('button', { name: /^Rembourser 6,67\s€$/ })).toBeEnabled();
    });
    it('3 of 3 show 10,00 EUR', () => {
      render(<RefundSelector ticket="1" lines={one} amountOf={proRata} defaultValue={{ p: 3 }} />);
      expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^10,00\s€$/);
    });
    it('total sums amountOf over selected lines', () => {
      const amountOf = vi.fn(
        (id: string, qty: number) => (id === 'a' ? 1_500_000 : 2_250_000) * qty,
      );
      render(
        <RefundSelector
          ticket="1"
          lines={[
            { id: 'a', name: 'A', detail: 'd', unitAmount: 1, sold: 1 },
            { id: 'b', name: 'B', detail: 'd', unitAmount: 1, sold: 2 },
          ]}
          amountOf={amountOf}
          defaultValue={{ a: 1, b: 2 }}
        />,
      );
      expect(screen.getByText('À rembourser').nextElementSibling).toHaveTextContent(/^6,00\s€$/);
      expect(amountOf).toHaveBeenCalledWith('b', 2);
    });
  });
  it('labels override the visible and accessible copy, defaults kept for the rest', () => {
    render(
      <RefundSelector
        ticket="0148"
        lines={lines}
        defaultValue={{ l2: 1 }}
        labels={{
          title: 'Refund of ticket {ticket}',
          total: 'To refund',
          refundLine: 'Refund {name}',
          quantityOf: 'Quantity: {name}',
          alreadyRefunded: 'Already refunded',
          confirm: 'Refund {amount}',
        }}
      />,
    );
    expect(screen.getByRole('region', { name: 'Refund of ticket 0148' })).toBeInTheDocument();
    expect(screen.getByText('To refund')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Refund Lentilles vertes' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Quantity: Savon d’Alep' })).toBeInTheDocument();
    expect(screen.getByText('Already refunded')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Refund 4,90\s€$/ })).toBeInTheDocument();
  });
  it('selectLines label applies when nothing is selected', () => {
    render(<RefundSelector ticket="1" lines={lines} labels={{ selectLines: 'Pick lines' }} />);
    expect(screen.getByRole('button', { name: 'Pick lines' })).toBeDisabled();
  });
  it('shows the marker of a line as an amber badge', () => {
    render(
      <RefundSelector
        ticket="0148"
        lines={[{ ...lines[1]!, marker: 'Contrôle de stock' }, lines[0]!]}
      />,
    );
    expect(screen.getByText('Contrôle de stock')).toHaveClass('kl-tone-amber');
    expect(screen.getAllByText(/Contrôle de stock/)).toHaveLength(1);
  });
  describe('methods', () => {
    const methods = [
      { method: 'cash', label: 'Rembourser en espèces {amount}' },
      { method: 'card', label: 'Rembourser par carte {amount}' },
    ];
    it('shows one button per method with the amount, disabled while nothing is selected', () => {
      render(<RefundSelector ticket="1" lines={lines} methods={methods} />);
      expect(screen.getByRole('group', { name: 'Mode de remboursement' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /^Rembourser en espèces 0,00\s€$/ }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: /^Rembourser par carte 0,00\s€$/ })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Sélectionnez des lignes' })).toBeNull();
    });
    it('each button reports its method, the quantities and the restock choice', async () => {
      const onRefund = vi.fn();
      render(
        <RefundSelector
          ticket="1"
          lines={lines}
          methods={methods}
          defaultValue={{ l2: 1 }}
          onRefund={onRefund}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: /^Rembourser par carte 4,90\s€$/ }));
      expect(onRefund).toHaveBeenCalledWith('card', { l2: 1 }, { restock: true });
      await userEvent.click(screen.getByRole('button', { name: /^Rembourser en espèces/ }));
      expect(onRefund).toHaveBeenLastCalledWith('cash', { l2: 1 }, { restock: true });
    });
    it('restock is checked by default, can be unchecked, and is reported', async () => {
      const onRefund = vi.fn();
      const onRestockChange = vi.fn();
      render(
        <RefundSelector
          ticket="1"
          lines={lines}
          methods={methods}
          defaultValue={{ l2: 1 }}
          onRefund={onRefund}
          onRestockChange={onRestockChange}
        />,
      );
      const box = screen.getByRole('checkbox', { name: 'Remettre en stock' });
      expect(box).toBeChecked();
      await userEvent.click(box);
      expect(onRestockChange).toHaveBeenCalledWith(false);
      await userEvent.click(screen.getByRole('button', { name: /^Rembourser en espèces/ }));
      expect(onRefund).toHaveBeenCalledWith('cash', { l2: 1 }, { restock: false });
    });
    it('restock is controlled when set; defaultRestock=false starts unchecked', () => {
      const { rerender } = render(
        <RefundSelector ticket="1" lines={lines} methods={methods} restock={false} />,
      );
      expect(screen.getByRole('checkbox', { name: 'Remettre en stock' })).not.toBeChecked();
      rerender(<RefundSelector ticket="1" lines={lines} methods={methods} restock />);
      expect(screen.getByRole('checkbox', { name: 'Remettre en stock' })).toBeChecked();
    });
    it('defaultRestock false starts unchecked', () => {
      render(<RefundSelector ticket="1" lines={lines} methods={methods} defaultRestock={false} />);
      expect(screen.getByRole('checkbox', { name: 'Remettre en stock' })).not.toBeChecked();
    });
    it('the first method is the primary action, the others secondary', () => {
      render(<RefundSelector ticket="1" lines={lines} methods={methods} />);
      expect(screen.getByRole('button', { name: /espèces/ })).toHaveClass('kl-btn--primary');
      expect(screen.getByRole('button', { name: /carte/ })).toHaveClass('kl-btn--secondary');
    });
    it('rows share one grid: name, control and amount are separate cells of each row', () => {
      render(<RefundSelector ticket="1" lines={lines} methods={methods} />);
      for (const row of screen.getAllByRole('listitem')) {
        expect(row.children).toHaveLength(3);
        expect(row.children[1]).toHaveClass('kl-refund__ctl');
        expect(row.children[2]?.tagName).toBe('OUTPUT');
      }
    });
    it('the checkbox of a weighed line keeps its accessible name without a visible label', () => {
      render(<RefundSelector ticket="1" lines={lines} methods={methods} />);
      expect(
        screen.getByRole('checkbox', { name: 'Rembourser Lentilles vertes' }).closest('label'),
      ).not.toHaveTextContent('Rembourser');
    });
  });
});
