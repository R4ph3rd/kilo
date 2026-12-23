import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductImage } from './ProductImage';

describe('ProductImage', () => {
  it('renders a lazy photo with its alt text', () => {
    render(<ProductImage src="/p.jpg" alt="Pommes Gala" />);
    const img = screen.getByRole('img', { name: 'Pommes Gala' });
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
  });
  it('is eager on request', () => {
    render(<ProductImage src="/p.jpg" alt="x" eager />);
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'eager');
  });
  it('shows no picture and no illustration without a src: tint and category label only', () => {
    const { container } = render(
      <ProductImage alt="Lentilles" category="vrac-sale" categoryLabel="Vrac salé" />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(container.firstChild).toHaveClass('kl-pimg--empty', 'kl-pimg--cat-vrac-sale');
    expect(container.querySelector('.kl-pimg__ph')).toHaveTextContent('Vrac salé');
  });
  it('is the tint alone without a label', () => {
    const { container } = render(<ProductImage alt="Lait" category="cremerie" />);
    expect(container.querySelector('img, svg, .kl-pimg__ph')).toBeNull();
    expect(container.firstChild).toHaveClass('kl-pimg--empty');
  });
  it('shows the same placeholder when the picture fails to load', () => {
    const { container } = render(
      <ProductImage src="/broken.webp" alt="Pommes" category="fruits" categoryLabel="Fruits" />,
    );
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('.kl-pimg__ph')).toHaveTextContent('Fruits');
  });
  it('can still show the category illustration on request (aisle tiles, hero banners)', () => {
    const { container } = render(<ProductImage alt="" category="fruits" fallback="illustration" />);
    expect(container.querySelector('svg')).toHaveClass('kl-ill--fruits');
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('contain mode marks the box as a cut-out on its tint', () => {
    const { container } = render(
      <ProductImage src="/p.webp" alt="Pomme" category="fruits" fit="contain" />,
    );
    expect(container.firstChild).toHaveClass('kl-pimg--contain', 'kl-pimg--cat-fruits');
  });
  it('cover is the default, and the empty placeholder is never a cut-out', () => {
    const { container, rerender } = render(<ProductImage src="/p.jpg" alt="x" />);
    expect(container.firstChild).not.toHaveClass('kl-pimg--contain');
    rerender(<ProductImage alt="x" fit="contain" />);
    expect(container.firstChild).not.toHaveClass('kl-pimg--contain');
  });
  it('shapes the box by ratio and can be dimmed', () => {
    render(<ProductImage alt="x" ratio="wide" dimmed data-testid="b" />);
    expect(screen.getByTestId('b')).toHaveClass('kl-pimg--wide', 'kl-pimg--dim');
  });
  it('shows a skeleton until the photo has loaded, then the photo', () => {
    const { container } = render(<ProductImage src="/p.jpg" alt="Pommes" />);
    expect(container.firstChild).toHaveClass('kl-pimg--loading');
    fireEvent.load(screen.getByRole('img', { name: 'Pommes' }));
    expect(container.firstChild).not.toHaveClass('kl-pimg--loading');
  });
  it('has no skeleton for the placeholder', () => {
    const { container } = render(<ProductImage alt="x" />);
    expect(container.firstChild).not.toHaveClass('kl-pimg--loading');
  });
});
