import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriceBreakdown } from './PriceBreakdown';

const base = {
  rows: [
    ['Colis', '10 kg · 38,00 € HT'],
    ['Marque cible', '35 %'],
  ] as [string, string][],
  rounded: 6_300_000,
  realMargin: '35,1 %',
  targetMargin: '35 %',
};
describe('PriceBreakdown', () => {
  it('lists the rows and the rounded price', () => {
    render(<PriceBreakdown {...base} />);
    expect(screen.getByText('Colis')).toBeInTheDocument();
    expect(screen.getByText('10 kg · 38,00 € HT')).toBeInTheDocument();
    expect(screen.getByText('6,30 €', { exact: false, selector: 'output' })).toBeInTheDocument();
  });
  it('success banner when no floor is breached', () => {
    const { container } = render(<PriceBreakdown {...base} floorPrice={5_700_000} />);
    const banner = container.querySelector('.kl-banner');
    expect(banner).toHaveClass('kl-tone-leaf');
    expect(banner).toHaveTextContent('Marque réelle 35,1 %');
    expect(banner).toHaveTextContent('Cible 35 %');
  });
  it('refuses a price under the floor', () => {
    render(<PriceBreakdown {...base} rounded={5_500_000} floorPrice={5_700_000} />);
    const a = screen.getByRole('alert');
    expect(a).toHaveTextContent('Prix sous la marge plancher');
    expect(a).toHaveTextContent('Prix minimal : 5,70 €/kg');
  });
  it('a price equal to the floor is accepted', () => {
    render(<PriceBreakdown {...base} rounded={5_700_000} floorPrice={5_700_000} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
