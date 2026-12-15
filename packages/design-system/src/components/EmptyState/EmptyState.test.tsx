import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('renders title, text and action', () => {
    render(
      <EmptyState title="Aucune étiquette" action={<button type="button">Voir</button>}>
        Elles arrivent.
      </EmptyState>,
    );
    expect(screen.getByRole('heading', { name: 'Aucune étiquette' })).toBeInTheDocument();
    expect(screen.getByText('Elles arrivent.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voir' })).toBeInTheDocument();
  });
});
