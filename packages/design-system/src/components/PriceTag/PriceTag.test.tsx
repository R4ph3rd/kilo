import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriceTag } from './PriceTag';

const text = (el: HTMLElement) => el.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('PriceTag', () => {
  it('shows the TTC price with its unit', () => {
    render(<PriceTag price={6_300_000} unit="kg" data-testid="p" />);
    expect(text(screen.getByTestId('p'))).toBe('6,30 €/kg');
  });
  it('shows a lump price without a unit', () => {
    render(<PriceTag price={12_000_000} data-testid="p" />);
    expect(text(screen.getByTestId('p'))).toBe('12,00 €');
    expect(screen.getByTestId('p')).not.toHaveClass('kl-price--promo');
  });
  it('shows pièce as a unit', () => {
    render(<PriceTag price={1_250_000} unit="pièce" data-testid="p" />);
    expect(text(screen.getByTestId('p'))).toBe('1,25 €/pièce');
  });
  it('promo: new price, struck original (read by screen readers) and rounded-down percent', () => {
    render(<PriceTag price={8_000_000} promoPrice={6_000_000} unit="kg" data-testid="p" />);
    const el = screen.getByTestId('p');
    expect(el).toHaveClass('kl-price--promo');
    expect(el.querySelector('.kl-price__now')?.textContent).toMatch(/^6,00.€\/kg$/);
    const was = el.querySelector('s') as HTMLElement;
    expect(text(was)).toBe('Prix initial 8,00 €');
    expect(text(el.querySelector('.kl-badge') as HTMLElement)).toBe('−25 %');
  });
  it('rounds the percent down: 33,3 % shows 33', () => {
    render(<PriceTag price={3_000_000} promoPrice={2_000_000} data-testid="p" />);
    expect(text(screen.getByTestId('p').querySelector('.kl-badge') as HTMLElement)).toBe('−33 %');
  });
  it('ignores a promo price that is not lower', () => {
    render(<PriceTag price={3_000_000} promoPrice={3_000_000} data-testid="p" />);
    expect(screen.getByTestId('p').querySelector('s')).toBeNull();
  });
  it('rejects float money', () => {
    expect(() => render(<PriceTag price={6.3} />)).toThrow(/micro-euros/);
  });
  it('lg size', () => {
    render(<PriceTag price={1_000_000} size="lg" data-testid="p" />);
    expect(screen.getByTestId('p')).toHaveClass('kl-price--lg');
  });
});
