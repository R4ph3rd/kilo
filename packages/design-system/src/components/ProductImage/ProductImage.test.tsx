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
  it('falls back to the category illustration without a photo', () => {
    const { container } = render(<ProductImage alt="Lentilles" category="vrac-sale" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toHaveClass('kl-ill--vrac-sale');
    expect(screen.getByRole('img', { name: 'Lentilles' })).toBeInTheDocument();
  });
  it('falls back when the photo fails to load', () => {
    const { container } = render(<ProductImage src="/broken.jpg" alt="Pommes" category="fruits" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).toHaveClass('kl-ill--fruits');
  });
  it('shapes the box by ratio and can be dimmed', () => {
    render(<ProductImage alt="x" ratio="wide" dimmed data-testid="b" />);
    expect(screen.getByTestId('b')).toHaveClass('kl-pimg--wide', 'kl-pimg--dim');
  });
  it('a decorative image (empty alt) is hidden from assistive technology', () => {
    const { container } = render(<ProductImage alt="" category="fruits" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('shows a skeleton until the photo has loaded, then the photo', () => {
    const { container } = render(<ProductImage src="/p.jpg" alt="Pommes" />);
    expect(container.firstChild).toHaveClass('kl-pimg--loading');
    fireEvent.load(screen.getByRole('img', { name: 'Pommes' }));
    expect(container.firstChild).not.toHaveClass('kl-pimg--loading');
  });
  it('has no skeleton for the illustration fallback', () => {
    const { container } = render(<ProductImage alt="x" />);
    expect(container.firstChild).not.toHaveClass('kl-pimg--loading');
  });
});
