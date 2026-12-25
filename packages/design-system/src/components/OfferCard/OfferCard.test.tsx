import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OfferCard } from './OfferCard';

const text = (el: Element | null) => el?.textContent?.replace(/[\u00a0\u202f]/g, ' ');

describe('OfferCard', () => {
  it('panier: title, validity, content, price and CTA', () => {
    const onCta = vi.fn();
    const { container } = render(
      <OfferCard
        title="Panier de saison"
        validity="Jusqu'au 31/12/2026"
        items={['2 kg de pommes', '1 kg de carottes']}
        price={12_000_000}
        originalPrice={15_000_000}
        ctaLabel="Voir le panier"
        onCta={onCta}
      />,
    );
    expect(screen.getByRole('article', { name: 'Panier de saison' })).toBeInTheDocument();
    expect(screen.getByText("Jusqu'au 31/12/2026")).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(text(container.querySelector('.kl-price__amount'))).toBe('12,00 €');
    expect(text(container.querySelector('s'))).toBe('Prix initial 15,00 €');
    fireEvent.click(screen.getByRole('button', { name: 'Voir le panier' }));
    expect(onCta).toHaveBeenCalledOnce();
  });
  it('percent offer without price shows the badge', () => {
    const { container } = render(
      <OfferCard title="Fruits de saison" badge="−20 % sur les fruits" ctaLabel="Voir" />,
    );
    expect(screen.getByText('−20 % sur les fruits')).toBeInTheDocument();
    expect(container.querySelector('.kl-price')).toBeNull();
  });
  it('without a photo it shows the category illustration', () => {
    const { container } = render(<OfferCard title="x" category="cremerie" ctaLabel="Voir" />);
    expect(container.querySelector('svg')).toHaveClass('kl-ill--cremerie');
  });
  it('title is a link with href', () => {
    render(<OfferCard title="Panier" href="#/offres/1" ctaLabel="Voir" />);
    expect(screen.getByRole('link', { name: 'Panier' })).toHaveAttribute('href', '#/offres/1');
  });
  it('ctaDisabled disables the button', () => {
    const onCta = vi.fn();
    render(<OfferCard title="x" ctaLabel="Ajouter" ctaDisabled onCta={onCta} />);
    const b = screen.getByRole('button', { name: 'Ajouter' });
    expect(b).toBeDisabled();
    fireEvent.click(b);
    expect(onCta).not.toHaveBeenCalled();
  });
});

describe('OfferCard, AI-generated photo', () => {
  it('shows the label and takes another caption', () => {
    render(
      <OfferCard
        title="Panier"
        ctaLabel="Ajouter"
        imageSrc="/p.jpg"
        imageGenerated
        imageCaption="Visuel IA"
      />,
    );
    expect(screen.getByText('Image IA')).toBeInTheDocument();
    expect(screen.getByText('Visuel IA')).toBeInTheDocument();
  });
});
