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
  it('showEmail false: no e-mail field, values.email and its error are ignored', () => {
    const onChange = vi.fn();
    const values = { ...empty, email: 'client@exemple.test' };
    render(
      <CheckoutContact
        values={values}
        onChange={onChange}
        errors={{ email: 'Adresse invalide.' }}
        showEmail={false}
      />,
    );
    expect(screen.queryByLabelText('E-mail (facultatif)')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('client@exemple.test')).not.toBeInTheDocument();
    expect(screen.queryByText('Adresse invalide.')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'A' } });
    expect(onChange).toHaveBeenCalledWith({ ...values, name: 'A' });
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
