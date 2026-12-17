import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SidebarLayout } from './SidebarLayout';

describe('SidebarLayout', () => {
  it('renders the side content in a named complementary region and the main content', () => {
    render(
      <SidebarLayout aside={<p>Catégories</p>} asideLabel="Filtres" data-testid="l">
        <p>Produits</p>
      </SidebarLayout>,
    );
    expect(screen.getByRole('complementary', { name: 'Filtres' })).toHaveTextContent('Catégories');
    expect(screen.getByText('Produits')).toBeInTheDocument();
    expect(screen.getByTestId('l')).toHaveClass('kl-side');
  });
  it('the aside comes first in the DOM (reading order on phones)', () => {
    const { container } = render(
      <SidebarLayout aside={<p>A</p>}>
        <p>B</p>
      </SidebarLayout>,
    );
    expect(container.querySelector('.kl-side')?.firstElementChild).toHaveClass('kl-side__aside');
  });
});
