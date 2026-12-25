import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SearchField } from '../SearchField/SearchField';
import { StoreHeader } from './StoreHeader';

describe('StoreHeader', () => {
  it('shows the store name in a banner landmark', () => {
    render(<StoreHeader name="Vrac et Primeur" cartCount={0} />);
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByText('Vrac et Primeur')).toBeInTheDocument();
  });
  it('name links home when homeHref is given', () => {
    render(<StoreHeader name="Vrac" homeHref="#/" cartCount={0} />);
    expect(screen.getByRole('link', { name: 'Vrac' })).toHaveAttribute('href', '#/');
  });
  it('cart button carries the count, in its name and as a badge', () => {
    const onCart = vi.fn();
    render(<StoreHeader name="V" cartCount={3} onCartClick={onCart} />);
    const b = screen.getByRole('button', { name: 'Panier, 3 articles' });
    expect(b).toHaveTextContent('3');
    fireEvent.click(b);
    expect(onCart).toHaveBeenCalledOnce();
  });
  it('singular and empty cart', () => {
    const { rerender, container } = render(<StoreHeader name="V" cartCount={1} />);
    expect(screen.getByRole('button', { name: 'Panier, 1 article' })).toBeInTheDocument();
    rerender(<StoreHeader name="V" cartCount={0} />);
    expect(screen.getByRole('button', { name: 'Panier, 0 article' })).toBeInTheDocument();
    expect(container.querySelector('.kl-sh__count')).toBeNull();
  });
  it('caps a large count', () => {
    render(<StoreHeader name="V" cartCount={120} />);
    expect(screen.getByRole('button', { name: /Panier/ })).toHaveTextContent('99+');
  });
  it('renders the search and account slots', () => {
    render(
      <StoreHeader name="V" cartCount={0} search={<SearchField />} account={<span>Compte</span>} />,
    );
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.getByText('Compte')).toBeInTheDocument();
  });
  it('logo {src, alt} renders a sized image inside the home link', () => {
    const { container } = render(
      <StoreHeader name="V" homeHref="#/" cartCount={0} logo={{ src: '/logo.png', alt: 'Logo' }} />,
    );
    const img = screen.getByRole('img', { name: 'Logo' });
    expect(img).toHaveAttribute('src', '/logo.png');
    expect(container.querySelector('a.kl-sh__brand .kl-sh__logo--img img')).toBe(img);
  });
  it('logo still accepts any node, without the image sizing', () => {
    const { container } = render(<StoreHeader name="V" cartCount={0} logo={<span>L</span>} />);
    expect(container.querySelector('.kl-sh__logo')).toHaveTextContent('L');
    expect(container.querySelector('.kl-sh__logo--img')).toBeNull();
  });
  it('menu button only when onMenuClick is given', () => {
    const onMenu = vi.fn();
    const { rerender } = render(<StoreHeader name="V" cartCount={0} />);
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    rerender(<StoreHeader name="V" cartCount={0} onMenuClick={onMenu} />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(onMenu).toHaveBeenCalledOnce();
  });
  it('accountLabel renders an icon-only button (below md) and a labelled one (from md)', () => {
    const onAccount = vi.fn();
    const { container } = render(
      <StoreHeader name="V" cartCount={0} accountLabel="Se connecter" onAccountClick={onAccount} />,
    );
    expect(
      container.querySelector('.kl-sh__acc-compact [aria-label="Se connecter"]'),
    ).not.toBeNull();
    expect(container.querySelector('.kl-sh__acc-full')).toHaveTextContent('Se connecter');
    fireEvent.click(container.querySelector('.kl-sh__acc-compact button') as HTMLElement);
    expect(onAccount).toHaveBeenCalledOnce();
  });
  it('label and count sit in a flex span with a gap (no « Panier2 »)', () => {
    const { container } = render(<StoreHeader name="V" cartCount={2} />);
    const span = container.querySelector('.kl-sh__cart > span') as HTMLElement;
    expect(span.querySelector('.kl-sh__cart-label')).not.toBeNull();
    expect(span.querySelector('.kl-sh__count')).not.toBeNull();
  });
  it('empty cart has its own class (icon centred below md), a filled one does not', () => {
    const { rerender } = render(<StoreHeader name="V" cartCount={0} />);
    expect(screen.getByRole('button', { name: /Panier/ })).toHaveClass('kl-sh__cart--empty');
    rerender(<StoreHeader name="V" cartCount={1} />);
    expect(screen.getByRole('button', { name: /Panier/ })).not.toHaveClass('kl-sh__cart--empty');
  });
});
