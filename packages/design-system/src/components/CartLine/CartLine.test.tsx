import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CartLine } from './CartLine';

const weights = [
  { value: 250, label: '250 g' },
  { value: 500, label: '500 g' },
  { value: 1000, label: '1 kg' },
];
const text = (el: Element | null) => el?.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('CartLine', () => {
  it('without a picture it collapses to a small tinted square (no img, no illustration, no text)', () => {
    const { container } = render(<CartLine name="Lentilles" category="vrac-sale" lineTotal={1} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg.kl-ill')).toBeNull();
    expect(container.querySelector('.kl-cline__img')).toHaveClass('kl-pimg--empty');
    expect(container.querySelector('.kl-pimg__ph')).toBeNull();
  });
  it('counted: name, unit price, stepper (min 1), total, remove', () => {
    const onQty = vi.fn();
    const onRemove = vi.fn();
    const { container } = render(
      <CartLine
        name="Pommes Gala"
        unit="pièce"
        unitPrice={1_250_000}
        quantity={2}
        lineTotal={2_500_000}
        onQuantityChange={onQty}
        onRemove={onRemove}
      />,
    );
    expect(screen.getByRole('group', { name: 'Pommes Gala' })).toBeInTheDocument();
    expect(text(container.querySelector('.kl-cline__unit'))).toBe('1,25 €/pièce');
    expect(text(container.querySelector('.kl-cline__total'))).toBe('2,50 €');
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    expect(onQty).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByRole('button', { name: 'Retirer Pommes Gala' }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
  it('quantity 1 cannot go below 1 (removal is explicit)', () => {
    render(<CartLine name="x" quantity={1} lineTotal={1_000_000} />);
    expect(screen.getByRole('button', { name: 'Diminuer' })).toBeDisabled();
  });
  it('weighed: steps through the weight options and shows the estimate note', () => {
    const onWeight = vi.fn();
    const { container } = render(
      <CartLine
        name="Lentilles"
        unit="kg"
        unitPrice={6_300_000}
        weightOptions={weights}
        weight={500}
        estimated
        lineTotal={3_150_000}
        onWeightChange={onWeight}
      />,
    );
    expect(container.querySelector('output')).toHaveTextContent('500 g');
    expect(text(container.querySelector('.kl-cline__total'))).toBe('≈ 3,15 €');
    expect(screen.getByText('Prix au poids réel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Plus' }));
    expect(onWeight).toHaveBeenLastCalledWith(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Moins' }));
    expect(onWeight).toHaveBeenLastCalledWith(250);
  });
  it('weight stepper stops at both ends', () => {
    const { rerender } = render(
      <CartLine name="x" weightOptions={weights} weight={250} lineTotal={0} />,
    );
    expect(screen.getByRole('button', { name: 'Moins' })).toBeDisabled();
    rerender(<CartLine name="x" weightOptions={weights} weight={1000} lineTotal={0} />);
    expect(screen.getByRole('button', { name: 'Plus' })).toBeDisabled();
  });
  it('rejects a float line total', () => {
    expect(() => render(<CartLine name="x" lineTotal={2.5} />)).toThrow(/micro-euros/);
  });
});
