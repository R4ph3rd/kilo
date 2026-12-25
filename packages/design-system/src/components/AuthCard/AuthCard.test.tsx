import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AuthCard } from './AuthCard';

const values = { email: 'client@exemple.test', password: 'x' };

const css = readFileSync(resolve(__dirname, '../../styles/orders.css'), 'utf8');

describe('AuthCard', () => {
  it('clips the tab track so a stale pill cannot overflow, focus ring kept inside', () => {
    // jsdom has no layout: the guard is the style rule and the markup it targets.
    const { container } = render(
      <AuthCard values={values} onChange={() => {}} onSubmit={() => {}} />,
    );
    expect(container.querySelector('.kl-auth .kl-seg .kl-slide__pill')).toBeInTheDocument();
    expect(css).toMatch(/\.kl-auth \.kl-seg \{\s*overflow: hidden;/);
    expect(css).toMatch(/\.kl-auth \.kl-seg button:focus-visible \{\s*outline-offset: 1px;/);
  });
  it('sign in by default: submits mode and values', async () => {
    const onSubmit = vi.fn();
    render(<AuthCard values={values} onChange={() => {}} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute(
      'autocomplete',
      'current-password',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Me connecter' }));
    expect(onSubmit).toHaveBeenCalledWith('signIn', values);
  });
  it('switches to sign up with its hint, extra slot and fields', async () => {
    const onModeChange = vi.fn();
    const onChange = vi.fn();
    render(
      <AuthCard values={values} onChange={onChange} onSubmit={() => {}} onModeChange={onModeChange}>
        <p>consentement</p>
      </AuthCard>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Créer un compte' }));
    expect(onModeChange).toHaveBeenCalledWith('signUp');
    expect(screen.getByRole('button', { name: 'Créer mon compte' })).toBeInTheDocument();
    expect(screen.getByText('8 caractères au minimum.')).toBeInTheDocument();
    expect(screen.getByText('consentement')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'a@b.test' } });
    expect(onChange).toHaveBeenCalledWith({ ...values, email: 'a@b.test' });
  });
  it('error banner, field errors, loading and guest action', async () => {
    const onSubmit = vi.fn();
    const onGuest = vi.fn();
    render(
      <AuthCard
        mode="signIn"
        values={values}
        onChange={() => {}}
        onSubmit={onSubmit}
        onGuest={onGuest}
        error="E-mail ou mot de passe incorrect."
        errors={{ password: 'Trop court.' }}
        loading
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Connexion impossible');
    expect(screen.getByLabelText('Mot de passe')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Un instant…' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Commander sans compte' }));
    expect(onGuest).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
