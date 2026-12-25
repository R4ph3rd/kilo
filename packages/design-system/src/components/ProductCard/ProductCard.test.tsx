import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Grid } from '../Grid/Grid';
import { ProductCard } from './ProductCard';

const base = { name: 'Pommes Gala', price: 3_200_000, unit: 'kg', category: 'fruits' as const };
const weights = [
  { value: 250, label: '250 g' },
  { value: 500, label: '500 g' },
  { value: 1000, label: '1 kg' },
];

describe('ProductCard', () => {
  it('in stock: name, price, availability chip, add button', () => {
    const onAdd = vi.fn();
    render(<ProductCard {...base} description="Croquantes" onAdd={onAdd} />);
    expect(screen.getByRole('article', { name: 'Pommes Gala' })).toBeInTheDocument();
    expect(screen.getByText('En stock')).toBeInTheDocument();
    expect(screen.getByText('Croquantes')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter Pommes Gala' }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
  it('low stock keeps the add button', () => {
    render(<ProductCard {...base} stock="low" />);
    expect(screen.getByText('Bientôt épuisé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajouter Pommes Gala' })).toBeEnabled();
  });
  it('out of stock: chip, disabled button, dimmed card', () => {
    const { container } = render(<ProductCard {...base} stock="out" data-testid="c" />);
    expect(screen.getByText('Épuisé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Indisponible' })).toBeDisabled();
    expect(screen.getByTestId('c')).toHaveClass('kl-pcard--out');
    expect(container.querySelector('.kl-pimg--dim')).not.toBeNull();
  });
  it('in the cart: quantity stepper replaces the add button', () => {
    const onChange = vi.fn();
    render(<ProductCard {...base} unit="pièce" quantity={2} onQuantityChange={onChange} />);
    expect(screen.queryByRole('button', { name: /Ajouter/ })).toBeNull();
    expect(screen.getByRole('group', { name: 'Quantité Pommes Gala' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    expect(onChange).toHaveBeenCalledWith(3);
  });
  it('promo shows the struck price', () => {
    const { container } = render(<ProductCard {...base} promoPrice={2_400_000} />);
    expect(container.querySelector('s')).not.toBeNull();
  });
  it('name is a link when href is given', () => {
    render(<ProductCard {...base} href="#/produit/12" />);
    expect(screen.getByRole('link', { name: 'Pommes Gala' })).toHaveAttribute(
      'href',
      '#/produit/12',
    );
  });
  it('weighed: weight steps, estimate and real weight note', () => {
    const onWeight = vi.fn();
    const onAdd = vi.fn();
    render(
      <ProductCard
        {...base}
        weightOptions={weights}
        weight={500}
        estimatedTotal={1_600_000}
        onWeightChange={onWeight}
        onAdd={onAdd}
      />,
    );
    expect(screen.getByRole('group', { name: 'Poids' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '500 g' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Prix au poids réel/)).toBeInTheDocument();
    expect(screen.getByText(/≈.1,60.€/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '1 kg' }));
    expect(onWeight).toHaveBeenCalledWith(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter Pommes Gala 500 g' }));
    expect(onAdd).toHaveBeenCalledOnce();
  });
  it('weighed and already in the cart: update button', () => {
    render(<ProductCard {...base} weightOptions={weights} weight={250} inCart />);
    expect(screen.getByRole('button', { name: /Mettre à jour Pommes Gala/ })).toBeInTheDocument();
    expect(screen.getByText('Dans le panier')).toBeInTheDocument();
  });
  it('weighed and out of stock: disabled', () => {
    render(<ProductCard {...base} weightOptions={weights} stock="out" />);
    expect(screen.getByRole('button', { name: /Indisponible/ })).toBeDisabled();
  });
  it('shows an action feedback under the button (item 17)', () => {
    render(<ProductCard {...base} feedback="Ajouté" feedbackKey={1} />);
    expect(screen.getByRole('status')).toHaveTextContent('Ajouté');
  });
  it('labels can be translated', () => {
    render(<ProductCard {...base} labels={{ inStock: 'In stock', add: 'Add' }} />);
    expect(screen.getByText('In stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Pommes Gala' })).toBeInTheDocument();
  });
  it('weight segments: one row up to three options, two columns for four', () => {
    const four = [...weights, { value: 2000, label: '2 kg' }];
    const { container, rerender } = render(<ProductCard {...base} weightOptions={weights} />);
    const w = () => container.querySelector('.kl-pcard__weight') as HTMLElement;
    expect(w().style.getPropertyValue('--kl-wcols')).toBe('3');
    rerender(<ProductCard {...base} weightOptions={four} />);
    expect(w().style.getPropertyValue('--kl-wcols')).toBe('2');
  });
  it('is built from the Card parts, in a fixed order (rows aligned in a Grid)', () => {
    render(
      <ProductCard {...base} description="Croquantes" weightOptions={weights} data-testid="c" />,
    );
    const card = screen.getByTestId('c');
    expect(card.tagName).toBe('ARTICLE');
    expect(card).toHaveClass('kl-ui-card', 'kl-pcard');
    expect(Array.from(card.children).map((c) => c.classList[c.classList.length - 1])).toEqual([
      'kl-pcard__media',
      'kl-pcard__head',
      'kl-pcard__body',
      'kl-pcard__weight',
      'kl-pcard__action',
    ]);
  });
});

describe('ProductCard, AI-generated photo', () => {
  it('passes the label to the picture only when asked', () => {
    const { rerender } = render(<ProductCard name="Noix" price={1_000_000} imageSrc="/n.jpg" />);
    expect(screen.queryByText('Image IA')).toBeNull();
    rerender(<ProductCard name="Noix" price={1_000_000} imageSrc="/n.jpg" imageGenerated />);
    expect(screen.getByText('Image IA')).toBeInTheDocument();
    expect(screen.getByText('Image générée par IA, non contractuelle')).toBeInTheDocument();
  });
});

describe('ProductCard, mixed row of personal and AI photos', () => {
  it('keeps the same parts in every card, the caption inside the picture row', () => {
    const { container } = render(
      <Grid min="size-card-w">
        <ProductCard name="Noix" price={1_000_000} imageSrc="/n.jpg" />
        <ProductCard name="Riz" price={1_000_000} imageSrc="/r.jpg" imageGenerated />
      </Grid>,
    );
    const cards = [...container.querySelectorAll('.kl-grid > .kl-pcard')];
    const parts = (c: Element) => [...c.children].map((e) => e.className);
    expect(cards).toHaveLength(2);
    // No extra row for the caption: the grid tracks are those of an uncaptioned card (R-S2b).
    expect(parts(cards[1]!)).toEqual(parts(cards[0]!));
    const caption = screen.getByText('Image générée par IA, non contractuelle');
    expect(caption).toBeVisible();
    expect(caption.closest('.kl-pcard__media')).not.toBeNull();
    expect(screen.getAllByText('Image IA')).toHaveLength(1);
  });
});
