import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WeighingLabel } from './WeighingLabel';

const props = {
  name: 'Lentilles vertes',
  weight: '0,742',
  pricePerKg: 6.3,
  total: 4.67,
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
});
