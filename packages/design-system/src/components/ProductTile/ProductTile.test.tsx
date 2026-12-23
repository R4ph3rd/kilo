import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProductTile } from './ProductTile';

describe('ProductTile', () => {
  it('shows name, price and unit', () => {
    render(<ProductTile name="Lentilles vertes" price={6_300_000} />);
    const b = screen.getByRole('button', { name: /Lentilles vertes/ });
    expect(b).toHaveTextContent('6,30 €');
    expect(b).toHaveTextContent('/kg');
    expect(b).toHaveClass('kl-cat-bulk');
  });
  it('fluid fills its grid cell; default is unchanged', () => {
    const { rerender } = render(<ProductTile name="A" price={1_000_000} />);
    expect(screen.getByRole('button')).not.toHaveClass('kl-tile--fluid');
    rerender(<ProductTile name="A" price={1_000_000} fluid />);
    expect(screen.getByRole('button')).toHaveClass('kl-tile--fluid');
  });
  it('calls onAdd', async () => {
    const onAdd = vi.fn();
    render(<ProductTile name="Clémentines" price={4_200_000} onAdd={onAdd} />);
    await userEvent.click(screen.getByRole('button'));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
  it('out of stock: Rupture badge replaces the reason and the tile is flagged', () => {
    render(<ProductTile name="Courge" price={2_800_000} stock="out" reason="top" />);
    const b = screen.getByRole('button');
    expect(b).toHaveClass('is-out');
    expect(screen.getByText('Rupture')).toBeInTheDocument();
    expect(screen.queryByText('Top ventes')).not.toBeInTheDocument();
  });
  it('low stock shows Stock bas', () => {
    render(<ProductTile name="Tomates" price={3_950_000} stock="low" />);
    expect(screen.getByText('Stock bas')).toBeInTheDocument();
  });
  it('reason tag, pinned and selected states', () => {
    render(<ProductTile name="Flocons" price={3_100_000} reason="expiring" pinned selected />);
    expect(screen.getByText('À écouler')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Épinglé' })).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveClass('is-selected');
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });
  it('passes data-testid and uses the piece unit', () => {
    render(<ProductTile name="Savon" price={4_900_000} unit="pièce" data-testid="tile-1" />);
    expect(screen.getByTestId('tile-1')).toHaveTextContent('/pièce');
  });
  it('renders an image when provided', () => {
    const { container } = render(<ProductTile name="Savon" price={4_900_000} image="/x.png" />);
    expect(container.querySelector('img')).toHaveAttribute('src', '/x.png');
  });
  it('out of stock stays tappable so the app can ask for confirmation', async () => {
    const onAdd = vi.fn();
    render(<ProductTile name="Courge" price={2_800_000} stock="out" onAdd={onAdd} />);
    const b = screen.getByRole('button');
    expect(b).toBeEnabled();
    expect(b).toHaveAttribute('data-stock', 'out');
    await userEvent.click(b);
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
  it('low stock keeps the reason chip and adds a warning badge with an icon', () => {
    render(<ProductTile name="Tomates" price={3_950_000} stock="low" reason="expiring" />);
    expect(screen.getByText('À écouler')).toBeInTheDocument();
    const low = screen.getByText('Stock bas');
    expect(low.closest('.kl-tile__low')).not.toBeNull();
    expect(low.closest('.kl-tile__low')?.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button')).toHaveAttribute('data-stock', 'low');
  });
  it('reason chip slot: default words, or a specific label for the dynamic zone', () => {
    const { rerender } = render(<ProductTile name="Flocons" price={3_100_000} reason="top" />);
    expect(screen.getByText('Top ventes')).toBeInTheDocument();
    rerender(
      <ProductTile name="Flocons" price={3_100_000} reason="top" reasonLabel="Top de la semaine" />,
    );
    expect(screen.getByText('Top de la semaine')).toBeInTheDocument();
    expect(screen.queryByText('Top ventes')).not.toBeInTheDocument();
  });
  it('a tap plays a transient flash and leaves no selected state behind', async () => {
    vi.useFakeTimers();
    const onAdd = vi.fn();
    render(<ProductTile name="Riz" price={1_000_000} onAdd={onAdd} />);
    const b = screen.getByRole('button');
    fireEvent.click(b);
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(b).toHaveClass('is-flash');
    expect(b).not.toHaveClass('is-selected');
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(b).not.toHaveClass('is-flash');
    expect(b).not.toHaveClass('is-selected');
    expect(b).not.toHaveAttribute('aria-pressed');
    vi.useRealTimers();
  });
  it('flash css is transient and disabled under reduced motion', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../../styles/kilo.css'), 'utf8');
    expect(css).toMatch(/\.kl-tile\.is-flash\{animation:kl-tile-flash \.25s/);
    expect(css).toMatch(/prefers-reduced-motion:reduce\)\{\.kl-tile\.is-flash\{animation:none/);
  });
});
