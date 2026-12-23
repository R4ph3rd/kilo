import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CategoryTile } from './CategoryTile';

describe('CategoryTile', () => {
  it('is a link named by its label, with a plain tint when there is no picture', () => {
    const { container } = render(<CategoryTile label="Fruits" category="fruits" href="#/fruits" />);
    const a = screen.getByRole('link', { name: 'Fruits' });
    expect(a).toHaveAttribute('href', '#/fruits');
    expect(container.querySelector('svg, img')).toBeNull();
    expect(container.querySelector('.kl-pimg')).toHaveClass(
      'kl-pimg--empty',
      'kl-pimg--cat-fruits',
    );
    expect(container.querySelector('.kl-pimg')).toBeEmptyDOMElement();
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
  it('shows the cut-out contained, and only the tint when it is absent or fails', () => {
    const { container, rerender } = render(
      <CategoryTile label="Fruits" category="fruits" href="#/f" imageSrc="/f.webp" />,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', '/f.webp');
    expect(container.querySelector('.kl-pimg')).toHaveClass('kl-pimg--contain');
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('svg, img')).toBeNull();
    rerender(<CategoryTile label="Fruits" category="fruits" href="#/f" />);
    expect(container.querySelector('svg, img')).toBeNull();
    expect(screen.getByRole('link', { name: 'Fruits' })).toBeInTheDocument();
  });
});
