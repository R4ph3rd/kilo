import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RepackLabel } from './RepackLabel';

const props = {
  name: 'Muesli maison',
  weight: '0,500',
  price: 4_900_000,
  pricePerKg: 9_800_000,
  dlc: '15/03/2027',
  lot: 'INT-1215',
  ingredients: 'flocons d’avoine, raisins secs, noisettes',
  allergens: 'gluten, fruits à coque',
};
describe('RepackLabel', () => {
  it('prints weight, prices, ingredients, emphasised allergens, DLC and lot', () => {
    render(<RepackLabel {...props} />);
    expect(screen.getByText('0,500 kg')).toBeInTheDocument();
    expect(screen.getByText('9,80 €')).toBeInTheDocument();
    expect(screen.getByText('4,90 €')).toBeInTheDocument();
    expect(screen.getByText(/Ingrédients : flocons/)).toBeInTheDocument();
    expect(screen.getByText('gluten, fruits à coque').tagName).toBe('STRONG');
    expect(screen.getByText('DLC / DDM 15/03/2027 · Lot INT-1215')).toBeInTheDocument();
  });
});
