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
});
