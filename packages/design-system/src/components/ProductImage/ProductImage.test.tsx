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

describe('ProductImage, AI-generated photo', () => {
  const caption = 'Image générée par IA, non contractuelle';
  it('shows the badge and the default caption, keeping the alt text', () => {
    render(<ProductImage src="/p.jpg" alt="Panier" generated data-testid="f" />);
    expect(screen.getByText(caption).tagName).toBe('FIGCAPTION');
    expect(screen.getByText('Image IA')).toHaveClass('kl-badge');
    expect(screen.getByRole('img', { name: 'Panier' }).tagName).toBe('IMG');
    expect(screen.getByTestId('f').tagName).toBe('FIGURE');
  });
  it('takes a caption and a badge label', () => {
    render(<ProductImage src="/p.jpg" alt="x" generated caption="Visuel IA" badgeLabel="IA" />);
    expect(screen.getByText('Visuel IA')).toBeInTheDocument();
    expect(screen.getByText('IA')).toBeInTheDocument();
    expect(screen.queryByText(caption)).toBeNull();
  });
  it('labels nothing for a personal photo, a missing photo or a failed one', () => {
    const { rerender, container } = render(<ProductImage src="/p.jpg" alt="x" />);
    expect(screen.queryByText(caption)).toBeNull();
    rerender(<ProductImage alt="x" generated />);
    expect(screen.queryByText(caption)).toBeNull();
    rerender(<ProductImage src="/broken.jpg" alt="x" generated />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(screen.queryByText(caption)).toBeNull();
    expect(screen.queryByText('Image IA')).toBeNull();
  });
  it('fills its parent with `fill`', () => {
    render(<ProductImage src="/p.jpg" alt="x" generated fill data-testid="f" />);
    expect(screen.getByTestId('f')).toHaveClass('kl-aiimg--fill');
  });
});
