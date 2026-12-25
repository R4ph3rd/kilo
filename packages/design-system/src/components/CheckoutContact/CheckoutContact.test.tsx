import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CheckoutContact } from './CheckoutContact';

const empty = { name: '', phone: '', email: '' };

describe('CheckoutContact', () => {
  it('labelled fields, e-mail optional, changes are controlled', () => {
    const onChange = vi.fn();
    render(<CheckoutContact values={empty} onChange={onChange} />);
    expect(screen.getByRole('group', { name: 'Vos coordonnées' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nom')).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText('E-mail (facultatif)')).not.toHaveAttribute('aria-required');
    fireEvent.change(screen.getByLabelText('Téléphone'), { target: { value: '0600000000' } });
    expect(onChange).toHaveBeenCalledWith({ ...empty, phone: '0600000000' });
  });
  it('errors mark the field invalid; disabled locks the block', () => {
    render(
      <CheckoutContact
        values={empty}
        onChange={() => {}}
        errors={{ phone: 'Saisissez un numéro.' }}
        disabled
      />,
    );
    expect(screen.getByLabelText('Téléphone')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Saisissez un numéro.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nom')).toBeDisabled();
  });
});
