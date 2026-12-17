import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StoreFooter } from './StoreFooter';

const hours = [
  { days: 'Lundi au vendredi', hours: '8 h 30 - 19 h 30' },
  { days: 'Dimanche', hours: 'Fermé' },
];

describe('StoreFooter', () => {
  it('is a contentinfo landmark with address, hours and pickup', () => {
    render(
      <StoreFooter
        name="Vrac et Primeur"
        address={['12 rue des Halles', '75001 Paris']}
        hours={hours}
        pickupInfo="Retirez votre commande en caisse."
      />,
    );
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByText('12 rue des Halles')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: "Horaires d'ouverture" })).toBeInTheDocument();
    expect(screen.getByText('Lundi au vendredi')).toBeInTheDocument();
    expect(screen.getByText('Fermé')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Retrait en magasin' })).toBeInTheDocument();
  });
  it('hides pickup and links when absent, shows them when present', () => {
    const { rerender } = render(<StoreFooter name="V" address={['a']} hours={hours} />);
    expect(screen.queryByRole('heading', { name: 'Retrait en magasin' })).toBeNull();
    rerender(
      <StoreFooter
        name="V"
        address={['a']}
        hours={hours}
        links={<a href="#/legal">Mentions légales</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Mentions légales' })).toBeInTheDocument();
  });
});
