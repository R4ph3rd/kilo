import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BrandHero } from './BrandHero';

const base = {
  headline: ['Frais', 'Local', 'En vrac'],
  ctaLabel: 'Découvrir la boutique',
};

describe('BrandHero', () => {
  it('renders one h1 with the three headline lines', () => {
    render(<BrandHero {...base} />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.querySelectorAll('.kl-bhero__line')).toHaveLength(3);
    expect(h1).toHaveTextContent('FraisLocalEn vrac');
  });
  it('lists the kicker with decorative ticks and shows the note', () => {
    const { container } = render(
      <BrandHero {...base} kicker={['Nouveau : en ligne', 'De saison']} note="Sans compte." />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(container.querySelectorAll('.kl-bhero__kicker svg[aria-hidden="true"]')).toHaveLength(2);
    expect(screen.getByText('Sans compte.')).toBeInTheDocument();
  });
  it('CTA is a link with ctaHref and a button with onCta', () => {
    const { rerender } = render(<BrandHero {...base} ctaHref="#/produits" />);
    expect(screen.getByRole('link', { name: 'Découvrir la boutique' })).toHaveAttribute(
      'href',
      '#/produits',
    );
    const onCta = vi.fn();
    rerender(<BrandHero {...base} onCta={onCta} />);
    fireEvent.click(screen.getByRole('button', { name: 'Découvrir la boutique' }));
    expect(onCta).toHaveBeenCalled();
  });
  it('renders the media slot and a decorative stamp word', () => {
    render(<BrandHero {...base} media={<i data-testid="m" />} stampWord="Miam" />);
    expect(screen.getByTestId('m')).toBeInTheDocument();
    expect(screen.getByText('Miam')).toHaveAttribute('aria-hidden', 'true');
  });
  it('renders without media or stamp', () => {
    const { container } = render(<BrandHero {...base} />);
    expect(container.querySelector('.kl-bhero__media')).toBeNull();
  });
});
