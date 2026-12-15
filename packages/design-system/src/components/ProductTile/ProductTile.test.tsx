import { render, screen } from '@testing-library/react';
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
});
