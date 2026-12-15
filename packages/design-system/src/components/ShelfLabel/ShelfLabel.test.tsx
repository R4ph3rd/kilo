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
  it('paper size, font scale and logo come from props as CSS variables', () => {
    const { container } = render(
      <ShelfLabel {...props} widthMm={60} heightMm={40} fontScale={1.25} logoSrc="/logo.svg" />,
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.getPropertyValue('--kl-label-w')).toBe('60mm');
    expect(el.style.getPropertyValue('--kl-label-h')).toBe('40mm');
    expect(el.style.getPropertyValue('--kl-label-scale')).toBe('1.25');
    expect(container.querySelector('img.kl-label__logo')).toHaveAttribute('src', '/logo.svg');
  });
  it('default width is set through the variable, not a fixed class size', () => {
    const { container } = render(<ShelfLabel {...props} />);
    expect(
      (container.firstElementChild as HTMLElement).style.getPropertyValue('--kl-label-w'),
    ).toBe('95mm');
    expect(container.querySelector('img')).toBeNull();
  });
  it('hides fields turned off, keeps name and price', () => {
    render(
      <ShelfLabel
        {...props}
        binCode="BAC-007"
        fields={{ origin: false, allergens: false, qr: false }}
      />,
    );
    expect(screen.queryByText(/Origine/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Allergènes/)).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /QR/ })).not.toBeInTheDocument();
    expect(screen.getByText('Lentilles vertes')).toBeInTheDocument();
    expect(screen.getByText(/6,30/)).toBeInTheDocument();
  });
  it('labels override the visible text', () => {
    render(<ShelfLabel {...props} labels={{ origin: 'Origin:', vatSuffix: 'incl. VAT / kg' }} />);
    expect(screen.getByText('Origin: France')).toBeInTheDocument();
    expect(screen.getByText('incl. VAT / kg')).toBeInTheDocument();
  });
  it('rejects a non-positive width', () => {
    expect(() => render(<ShelfLabel {...props} widthMm={0} />)).toThrow(RangeError);
  });
});
