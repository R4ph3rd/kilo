import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IconButton } from './IconButton';

describe('IconButton', () => {
  it('has an accessible name from label', () => {
    render(<IconButton icon="trash" label="Supprimer" />);
    expect(screen.getByRole('button', { name: 'Supprimer' })).toBeInTheDocument();
  });
  it('primary takes the brand fill class', () => {
    render(<IconButton icon="plus" label="Ajouter" variant="primary" />);
    expect(screen.getByRole('button', { name: 'Ajouter' })).toHaveClass(
      'kl-iconbtn',
      'kl-btn--primary',
    );
  });
  it('fires onClick and respects disabled', async () => {
    const onClick = vi.fn();
    const { rerender } = render(<IconButton icon="x" label="Fermer" onClick={onClick} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<IconButton icon="x" label="Fermer" onClick={onClick} disabled />);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
