import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Barcode, ean13 } from './Barcode';

describe('ean13', () => {
  // Known EAN-13 vectors (12 digits + expected check digit).
  it.each([
    ['400638133393', '4006381333931'],
    ['590123412345', '5901234123457'],
    ['978020137962', '9780201379624'],
    ['321000000000', '3210000000000'],
    ['000000000000', '0000000000000'],
  ])('computes the check digit of %s', (d12, full) => {
    expect(ean13(d12).text).toBe(full);
  });
  it('encodes 95 modules with start, centre and end guards', () => {
    const { bits } = ean13('590123412345');
    expect(bits).toHaveLength(95);
    expect(bits.slice(0, 3)).toBe('101');
    expect(bits.slice(45, 50)).toBe('01010');
    expect(bits.slice(92)).toBe('101');
  });
  it('uses the standard L, G and R digit patterns', () => {
    const { bits } = ean13('590123412345');
    expect(bits.slice(3, 10)).toBe('0001011'); // 9, L-code (parity of first digit 5 starts with L)
    expect(bits.slice(10, 17)).toBe('0100111'); // 0, G-code
    expect(bits.slice(85, 92)).toBe('1000100'); // check digit 7, R-code
  });
  it('ignores digits past the 12th', () => {
    expect(ean13('5901234123450').text).toBe('5901234123457');
  });
});

describe('Barcode', () => {
  it('renders an image with the full EAN as name and the digits below', () => {
    render(<Barcode digits="590123412345" />);
    expect(screen.getByRole('img', { name: 'Code EAN-13 5901234123457' })).toBeInTheDocument();
    expect(screen.getByText('5901234123457')).toBeInTheDocument();
  });
  it('draws one rect per dark module', () => {
    const { container } = render(<Barcode digits="590123412345" />);
    const dark = ean13('590123412345')
      .bits.split('')
      .filter((b) => b === '1').length;
    expect(container.querySelectorAll('rect')).toHaveLength(dark);
  });
});
