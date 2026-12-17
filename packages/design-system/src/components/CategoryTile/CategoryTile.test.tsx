import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CategoryTile } from './CategoryTile';

describe('CategoryTile', () => {
  it('is a link named by its label with the illustration hidden from assistive tech', () => {
    const { container } = render(<CategoryTile label="Fruits" category="fruits" href="#/fruits" />);
    const a = screen.getByRole('link', { name: 'Fruits' });
    expect(a).toHaveAttribute('href', '#/fruits');
    expect(container.querySelector('svg')).toHaveClass('kl-ill--fruits');
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
  it('shows the count with the French singular', () => {
    const { rerender } = render(<CategoryTile label="L" category="legumes" href="#" count={12} />);
    expect(screen.getByText('12 produits')).toBeInTheDocument();
    rerender(<CategoryTile label="L" category="legumes" href="#" count={1} />);
    expect(screen.getByText('1 produit')).toBeInTheDocument();
    rerender(<CategoryTile label="L" category="legumes" href="#" count={0} />);
    expect(screen.getByText('0 produit')).toBeInTheDocument();
  });
  it('no count caption without count; count words can be translated', () => {
    const { container, rerender } = render(<CategoryTile label="L" category="autre" href="#" />);
    expect(container.querySelector('.kl-ctile__count')).toBeNull();
    rerender(
      <CategoryTile
        label="L"
        category="autre"
        href="#"
        count={3}
        countLabel={(n) => `${n} items`}
      />,
    );
    expect(screen.getByText('3 items')).toBeInTheDocument();
  });
  it('calls onClick', () => {
    const onClick = vi.fn((e: React.MouseEvent) => e.preventDefault());
    render(<CategoryTile label="L" category="autre" href="#" onClick={onClick} />);
    fireEvent.click(screen.getByRole('link'));
    expect(onClick).toHaveBeenCalledOnce();
  });
  it('shows the photo of the aisle first and keeps the illustration as the fallback', () => {
    const { container, rerender } = render(
      <CategoryTile label="Fruits" category="fruits" href="#/f" imageSrc="/f.jpg" />,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', '/f.jpg');
    rerender(<CategoryTile label="Fruits" category="fruits" href="#/f" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg.kl-ill--fruits')).not.toBeNull();
  });
});
