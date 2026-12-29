import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchField } from './SearchField';

describe('SearchField', () => {
  it('has the default accessible name', () => {
    render(<SearchField />);
    expect(screen.getByRole('searchbox', { name: 'Rechercher un produit' })).toBeInTheDocument();
  });
  it('reports typed text', async () => {
    const onChange = vi.fn();
    render(<SearchField placeholder="Chercher" onChange={onChange} />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Chercher' }), 'ab');
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});

describe('SearchField width', () => {
  it('fullWidth adds the stretch modifier', () => {
    const { container } = render(<SearchField fullWidth />);
    expect(container.firstElementChild).toHaveClass('kl-search', 'kl-search--full');
  });
});

describe('SearchField disabled', () => {
  it('cannot be typed in', async () => {
    const onChange = vi.fn();
    render(<SearchField disabled onChange={onChange} />);
    expect(screen.getByRole('searchbox')).toBeDisabled();
    await userEvent.type(screen.getByRole('searchbox'), 'ab');
    expect(onChange).not.toHaveBeenCalled();
  });
});
