import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CategoryIllustration, storeCategories } from './CategoryIllustration';

describe('CategoryIllustration', () => {
  it('has the nine storefront categories, each drawn', () => {
    expect(storeCategories).toHaveLength(9);
    for (const c of storeCategories) {
      const { container, unmount } = render(<CategoryIllustration category={c} />);
      const svg = container.querySelector('svg');
      expect(svg).toHaveClass('kl-ill--' + c);
      expect(svg?.querySelectorAll('.a, .b, .c, .s').length).toBeGreaterThan(2);
      unmount();
    }
  });
  it('is decorative without a label', () => {
    const { container } = render(<CategoryIllustration category="fruits" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).toBeNull();
  });
  it('is announced with a label', () => {
    render(<CategoryIllustration category="legumes" label="Légumes" />);
    expect(screen.getByRole('img', { name: 'Légumes' })).toBeInTheDocument();
  });
});
