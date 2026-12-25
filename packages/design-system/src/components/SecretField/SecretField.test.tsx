import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SecretField } from './SecretField';

const noop = () => {};

describe('SecretField', () => {
  it('empty: a masked input, save disabled until something is typed, no remove or test', () => {
    render(<SecretField saved={false} onSave={noop} onRemove={noop} onTest={noop} />);
    const input = screen.getByLabelText('Clé API');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Retirer|Tester|Annuler|Remplacer/ })).toBeNull();
  });
  it('hands the trimmed value once and drops it from the DOM', async () => {
    const onSave = vi.fn();
    const { container } = render(<SecretField saved={false} onSave={onSave} onRemove={noop} />);
    await userEvent.type(screen.getByLabelText('Clé API'), '  sk-123 {Enter}');
    expect(onSave).toHaveBeenCalledExactlyOnceWith('sk-123');
    expect(screen.getByLabelText('Clé API')).toHaveValue('');
    expect(container.innerHTML).not.toContain('sk-123');
  });
  it('saved: says so, without any input or value', () => {
    const { container } = render(<SecretField saved onSave={noop} onRemove={noop} />);
    expect(screen.getByText('Clé enregistrée')).toBeInTheDocument();
    expect(container.querySelector('input')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tester la clé' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Clé API' })).toBeInTheDocument();
  });
  it('never shows the value again after the app marks it saved', async () => {
    function App() {
      const [saved, setSaved] = useState(false);
      return <SecretField saved={saved} onSave={() => setSaved(true)} onRemove={noop} />;
    }
    const { container } = render(<App />);
    await userEvent.type(screen.getByLabelText('Clé API'), 'sk-secret');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByText('Clé enregistrée')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('sk-secret');
  });
  it('Remplacer opens a focused empty input, Annuler goes back and returns the focus', async () => {
    render(<SecretField saved onSave={noop} onRemove={noop} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remplacer' }));
    const input = screen.getByLabelText('Clé API');
    expect(input).toHaveFocus();
    await userEvent.type(input, 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByRole('button', { name: 'Remplacer' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Remplacer' }));
    expect(screen.getByLabelText('Clé API')).toHaveValue('');
  });
  it('a replaced key is saved and the saved state returns', async () => {
    const onSave = vi.fn();
    render(<SecretField saved onSave={onSave} onRemove={noop} />);
    await userEvent.click(screen.getByRole('button', { name: 'Remplacer' }));
    await userEvent.type(screen.getByLabelText('Clé API'), 'new{Enter}');
    expect(onSave).toHaveBeenCalledWith('new');
    expect(screen.getByRole('button', { name: 'Remplacer' })).toHaveFocus();
  });
  it('removes and tests', async () => {
    const onRemove = vi.fn();
    const onTest = vi.fn();
    render(<SecretField saved onSave={noop} onRemove={onRemove} onTest={onTest} />);
    await userEvent.click(screen.getByRole('button', { name: 'Retirer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tester la clé' }));
    expect(onRemove).toHaveBeenCalledOnce();
    expect(onTest).toHaveBeenCalledOnce();
  });
  it('testing, disabled, error and feedback states', () => {
    const { rerender } = render(
      <SecretField saved onSave={noop} onRemove={noop} onTest={noop} testing />,
    );
    expect(screen.getByRole('button', { name: 'Test en cours' })).toBeDisabled();
    rerender(<SecretField saved onSave={noop} onRemove={noop} disabled />);
    expect(screen.getByRole('button', { name: 'Retirer' })).toBeDisabled();
    rerender(<SecretField saved onSave={noop} onRemove={noop} error="Clé refusée." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Clé refusée.');
    rerender(<SecretField saved onSave={noop} onRemove={noop} feedback="Clé valide" />);
    expect(screen.getByRole('status')).toHaveTextContent('Clé valide');
    rerender(<SecretField saved={false} onSave={noop} onRemove={noop} error="Échec." />);
    expect(screen.getByLabelText('Clé API')).toHaveAttribute('aria-invalid', 'true');
  });
});
