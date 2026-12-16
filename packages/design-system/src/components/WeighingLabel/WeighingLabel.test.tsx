import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WeighingLabel } from './WeighingLabel';

const props = {
  name: 'Lentilles vertes',
  weight: '0,742',
  pricePerKg: 6_300_000,
  total: 4_670_000,
  dlc: '30/11/2027',
  lot: 'L2411-07',
  itemCode: '00123',
};
describe('WeighingLabel', () => {
  it('prints net weight, unit price, total, DLC and lot', () => {
    render(<WeighingLabel {...props} />);
    expect(screen.getByText('0,742 kg')).toBeInTheDocument();
    expect(screen.getByText('6,30 €')).toBeInTheDocument();
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
    expect(screen.getByText('DLC / DDM 30/11/2027 · Lot L2411-07')).toBeInTheDocument();
  });
  it('embeds the item code and total in cents in the EAN-13 (prefix 21)', () => {
    render(<WeighingLabel {...props} />);
    // 21 + 00123 + 00467 = 12 digits, plus the computed check digit
    const img = screen.getByRole('img', { name: /Code EAN-13/ });
    expect(img.getAttribute('aria-label')).toMatch(/^Code EAN-13 210012300467\d$/);
  });
  it('encodes the same cents it prints on a half-cent amount (1,005 EUR)', () => {
    render(<WeighingLabel {...props} total={1_005_000} />);
    expect(screen.getAllByText('1,01 €').length).toBeGreaterThan(0);
    const img = screen.getByRole('img', { name: /Code EAN-13/ });
    expect(img.getAttribute('aria-label')).toMatch(/^Code EAN-13 210012300101\d$/);
  });
  it('refuses an item code that is not exactly 5 digits', () => {
    for (const itemCode of ['123', '001234', '12a45', '']) {
      expect(() => render(<WeighingLabel {...props} itemCode={itemCode} />)).toThrow(RangeError);
    }
  });
  it('refuses a total that does not fit the 5-digit price field', () => {
    expect(() => render(<WeighingLabel {...props} total={1_000_000_000} />)).toThrow(RangeError);
  });
  it('template options and hidden fields', () => {
    const { container } = render(
      <WeighingLabel
        {...props}
        widthMm={58}
        fontScale={0.9}
        fields={{ barcode: false, lot: false, pricePerKg: false }}
      />,
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.getPropertyValue('--kl-label-w')).toBe('58mm');
    expect(el.style.getPropertyValue('--kl-label-scale')).toBe('0.9');
    expect(screen.queryByText('6,30 €')).not.toBeInTheDocument();
    expect(screen.getByText('DLC / DDM 30/11/2027')).toBeInTheDocument();
    expect(container.querySelector('.kl-barcode')).toBeNull();
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
  });
  it('labels and logo', () => {
    const { container } = render(
      <WeighingLabel
        {...props}
        labels={{ weight: 'Net', total: 'Total' }}
        logoSrc="/l.svg"
        logoAlt="Logo"
      />,
    );
    expect(screen.getByText('Net')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('alt', 'Logo');
  });
});

describe('WeighingLabel ean13 prop', () => {
  const base = {
    name: 'Safran',
    weight: '0,100',
    pricePerKg: 12_345_000_000,
    total: 1_234_500_000,
    dlc: '30/11/2027',
    lot: 'L1',
    itemCode: '00123',
  };
  it('prints the given 6-digit-price code as is, above 999,99 EUR', () => {
    render(<WeighingLabel {...base} ean13="2001231234507" />);
    expect(screen.getByRole('img', { name: 'Code EAN-13 2001231234507' })).toBeInTheDocument();
    expect(screen.getByText('1 234,50 €')).toBeInTheDocument();
  });
  it('prints a 6-digit-price code for a small total too', () => {
    render(<WeighingLabel {...base} total={46_700_0} ean13="2001230046705" />);
    expect(screen.getByRole('img', { name: 'Code EAN-13 2001230046705' })).toBeInTheDocument();
  });
  it('rejects a wrong check digit or a malformed code', () => {
    expect(() => render(<WeighingLabel {...base} ean13="2001231234508" />)).toThrow(RangeError);
    expect(() => render(<WeighingLabel {...base} ean13="12345" />)).toThrow(RangeError);
  });
  it('still throws above 999,99 EUR without ean13', () => {
    expect(() => render(<WeighingLabel {...base} />)).toThrow(RangeError);
  });
  it('accepts ean13 alone, without itemCode', () => {
    const rest = { ...props, itemCode: undefined };
    render(<WeighingLabel {...rest} ean13="2100123004676" />);
    expect(screen.getByRole('img', { name: /Code EAN-13/ })).toBeInTheDocument();
  });
  it('throws without ean13 and without a valid itemCode', () => {
    const rest = { ...props, itemCode: undefined };
    // @ts-expect-error one of itemCode and ean13 is required by the type
    expect(() => render(<WeighingLabel {...rest} />)).toThrow(RangeError);
  });
});
