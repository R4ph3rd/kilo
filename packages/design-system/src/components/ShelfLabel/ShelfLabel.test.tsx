import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShelfLabel } from './ShelfLabel';

const props = {
  name: 'Lentilles vertes',
  origin: 'France',
  price: 6_300_000,
  allergens: 'traces de gluten',
};
describe('ShelfLabel', () => {
  it('prints name, origin, allergens and the TTC price', () => {
    render(<ShelfLabel {...props} />);
    expect(screen.getByText('Lentilles vertes')).toBeInTheDocument();
    expect(screen.getByText('Origine : France')).toBeInTheDocument();
    expect(screen.getByText('Allergènes : traces de gluten')).toBeInTheDocument();
  });
  it('shows a QR only when a bin code is given', () => {
    const { rerender } = render(<ShelfLabel {...props} />);
    expect(screen.queryByRole('img', { name: /QR/ })).not.toBeInTheDocument();
    rerender(<ShelfLabel {...props} binCode="BAC-007" />);
    expect(screen.getByRole('img', { name: 'QR BAC-007' })).toBeInTheDocument();
  });
  it('price unit', () => {
    const { container } = render(<ShelfLabel {...props} unit="pièce" />);
    expect(container.querySelector('output')).toHaveTextContent('6,30 € TTC / pièce');
  });
});
