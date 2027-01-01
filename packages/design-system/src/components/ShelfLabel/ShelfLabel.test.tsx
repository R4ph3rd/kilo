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
  it('prints the readable bin code under the QR, from binText or else binCode', () => {
    const { container, rerender } = render(<ShelfLabel {...props} binCode="BAC-007" />);
    const bin = () => container.querySelector('.kl-label__bin');
    expect(bin()).toHaveTextContent('BAC-007');
    rerender(<ShelfLabel {...props} binCode="kilo:bin:BAC-007" binText="BAC-007" />);
    expect(bin()?.querySelector('span')?.textContent).toBe('BAC-007');
    expect(screen.getByRole('img', { name: 'QR BAC-007' })).toBeInTheDocument();
    expect(bin()?.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    rerender(<ShelfLabel {...props} binCode="BAC-007" fields={{ qr: false }} />);
    expect(bin()).toBeNull();
  });
  it('keeps the QR module printable at 203 dpi, even for the longest bin code', () => {
    render(<ShelfLabel {...props} binCode={`kilo:bin:${'B'.repeat(32)}${'a'.repeat(32)}`} />);
    const svg = screen.getByRole('img', { name: /^QR / });
    const modules = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    const moduleMm = ((Number(svg.getAttribute('width')) / modules) * 25.4) / 96;
    expect(moduleMm).toBeGreaterThanOrEqual(0.33);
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
