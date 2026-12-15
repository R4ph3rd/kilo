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
  it('template options and hidden fields', () => {
    const { container } = render(
      <RepackLabel
        {...props}
        widthMm={80}
        heightMm={50}
        fontScale={1.1}
        logoSrc="/l.svg"
        fields={{ ingredients: false, lot: false }}
      />,
    );
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.getPropertyValue('--kl-label-w')).toBe('80mm');
    expect(el.style.getPropertyValue('--kl-label-h')).toBe('50mm');
    expect(container.querySelector('img.kl-label__logo')).not.toBeNull();
    expect(screen.queryByText(/Ingrédients/)).not.toBeInTheDocument();
    expect(screen.getByText('DLC / DDM 15/03/2027')).toBeInTheDocument();
  });
  it('labels override the visible text', () => {
    render(<RepackLabel {...props} labels={{ ingredients: 'Ingredients:', price: 'Price' }} />);
    expect(screen.getByText(/Ingredients:/)).toBeInTheDocument();
    expect(screen.getByText('Price')).toBeInTheDocument();
  });
});
