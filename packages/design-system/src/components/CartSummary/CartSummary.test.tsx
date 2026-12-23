import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CartSummary } from './CartSummary';

const text = (el: Element | null) => el?.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('CartSummary', () => {
  it('subtotal TTC, plural item count and the primary action', () => {
    const onCta = vi.fn();
    const { container } = render(
      <CartSummary itemsCount={3} subtotal={18_450_000} ctaLabel="Commander" onCta={onCta} />,
    );
    expect(screen.getByText('Sous-total TTC')).toBeInTheDocument();
    expect(screen.getByText('3 articles')).toBeInTheDocument();
    expect(text(container.querySelector('.kl-csum__total'))).toBe('18,45 €');
    fireEvent.click(screen.getByRole('button', { name: 'Commander' }));
    expect(onCta).toHaveBeenCalledOnce();
  });
  it('singular for 0 and 1 item', () => {
    const { rerender } = render(<CartSummary itemsCount={1} subtotal={0} ctaLabel="c" />);
    expect(screen.getByText('1 article')).toBeInTheDocument();
    rerender(<CartSummary itemsCount={0} subtotal={0} ctaLabel="c" />);
    expect(screen.getByText('0 article')).toBeInTheDocument();
  });
  it('estimated: approximate sign and note', () => {
    const { container } = render(
      <CartSummary itemsCount={1} subtotal={3_150_000} estimated ctaLabel="c" />,
    );
    expect(text(container.querySelector('.kl-csum__total'))).toBe('≈ 3,15 €');
    expect(screen.getByText(/poids réel/)).toBeInTheDocument();
  });
  it('can be disabled (empty cart)', () => {
    render(<CartSummary itemsCount={0} subtotal={0} ctaLabel="Commander" ctaDisabled />);
    expect(screen.getByRole('button', { name: 'Commander' })).toBeDisabled();
  });
  it('shows a note and an action feedback (item 17)', () => {
    render(
      <CartSummary
        itemsCount={1}
        subtotal={1_000_000}
        ctaLabel="c"
        note="Retrait en magasin"
        feedback="Panier enregistré"
        feedbackKey={1}
      />,
    );
    expect(screen.getByText('Retrait en magasin')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Panier enregistré');
  });
  it('rejects a float subtotal', () => {
    expect(() => render(<CartSummary itemsCount={1} subtotal={1.5} ctaLabel="c" />)).toThrow(
      /micro-euros/,
    );
  });
});
