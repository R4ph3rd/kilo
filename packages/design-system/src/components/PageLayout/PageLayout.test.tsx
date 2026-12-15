import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageLayout } from './PageLayout';

describe('PageLayout', () => {
  it('places nav, top, aside and content in their slots', () => {
    render(
      <PageLayout nav={<nav>menu</nav>} top={<header>barre</header>} aside={<aside>ticket</aside>}>
        centre
      </PageLayout>,
    );
    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveClass('kl-page__main--split');
    expect(screen.getByText('centre')).toHaveClass('kl-page__content');
  });
  it('without optional slots it collapses the grid', () => {
    render(<PageLayout data-testid="p">seul</PageLayout>);
    const el = screen.getByTestId('p');
    expect(el).toHaveClass('kl-page--nonav', 'kl-page--notop');
    expect(screen.getByRole('main')).not.toHaveClass('kl-page__main--split');
    expect(screen.getByText('seul')).toBeInTheDocument();
  });
});
