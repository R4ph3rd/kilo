import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BinCard } from './BinCard';

const base = {
  code: 'BAC-014',
  product: 'Riz basmati',
  lot: 'L2410-22',
  dlc: '03/2028',
  filledAt: '12/12',
  capacity: 15,
};
describe('BinCard', () => {
  it('shows identity, lot info and the quantity with a French decimal', () => {
    render(<BinCard {...base} remaining={2.4} />);
    expect(screen.getByText('BAC-014')).toBeInTheDocument();
    expect(screen.getByText('Lot L2410-22 · DDM 03/2028 · rempli le 12/12')).toBeInTheDocument();
    expect(screen.getByText('2,4 / 15 kg')).toBeInTheDocument();
  });
  it('exposes a meter', () => {
    render(<BinCard {...base} remaining={7.5} />);
    const m = screen.getByRole('meter', { name: 'Quantité restante' });
    expect(m).toHaveAttribute('aria-valuenow', '7.5');
    expect(m).toHaveAttribute('aria-valuemax', '15');
  });
  it('flags low stock under 20 percent only', () => {
    const { rerender } = render(<BinCard {...base} remaining={2.4} />);
    expect(screen.getByText('Stock bas')).toBeInTheDocument();
    rerender(<BinCard {...base} remaining={13.5} />);
    expect(screen.queryByText('Stock bas')).not.toBeInTheDocument();
  });
  it('refills', async () => {
    const onRefill = vi.fn();
    render(<BinCard {...base} remaining={1} onRefill={onRefill} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remplir' }));
    expect(onRefill).toHaveBeenCalledTimes(1);
  });
  it('supports the piece unit and label overrides', () => {
    render(
      <BinCard
        {...base}
        remaining={12}
        capacity={40}
        unit="pièce"
        labels={{ lot: 'Batch', dlc: 'DLC', refill: 'Refill' }}
      />,
    );
    expect(screen.getByText(/12 \/ 40 pièce/)).toBeInTheDocument();
    expect(screen.getByText(/Batch .* · DLC /)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refill' })).toBeInTheDocument();
  });
  it('takes the unit words from labels', () => {
    const { unmount } = render(<BinCard {...base} remaining={2.4} />);
    expect(screen.getByText('2,4 / 15 kg')).toBeInTheDocument();
    unmount();
    const second = render(
      <BinCard {...base} remaining={2.4} unit="kg" labels={{ unitKg: 'kilo' }} />,
    );
    expect(screen.getByText('2,4 / 15 kilo')).toBeInTheDocument();
    second.unmount();
    render(
      <BinCard {...base} remaining={12} capacity={40} unit="pièce" labels={{ unitPiece: 'pc' }} />,
    );
    expect(screen.getByText('12 / 40 pc')).toBeInTheDocument();
  });
});
