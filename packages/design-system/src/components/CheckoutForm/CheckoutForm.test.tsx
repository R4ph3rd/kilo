import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CheckoutForm } from './CheckoutForm';

describe('CheckoutForm', () => {
  it('shows the pay note and submits once', async () => {
    const onSubmit = vi.fn();
    render(
      <CheckoutForm submitLabel="Commander" onSubmit={onSubmit}>
        <p>bloc</p>
      </CheckoutForm>,
    );
    expect(screen.getByText('Paiement au retrait en magasin')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Commander' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });
  it('loading: busy button that does not submit', async () => {
    const onSubmit = vi.fn();
    render(
      <CheckoutForm submitLabel="Commander" onSubmit={onSubmit} loading>
        <p>bloc</p>
      </CheckoutForm>,
    );
    const button = screen.getByRole('button', { name: 'Envoi de la commande…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it('error state is an alert; disabled state blocks the button', () => {
    render(
      <CheckoutForm submitLabel="Commander" onSubmit={() => {}} error="Réessayez." disabled>
        <p>bloc</p>
      </CheckoutForm>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Commande non envoyée');
    expect(screen.getByRole('alert')).toHaveTextContent('Réessayez.');
    expect(screen.getByRole('button', { name: 'Commander' })).toBeDisabled();
  });
});
