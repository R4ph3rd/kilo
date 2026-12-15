import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog';

describe('Dialog', () => {
  it('is a labelled modal dialog inside a scrim', () => {
    const { container } = render(
      <Dialog title="Vendre ?" confirmLabel="Vendre">
        Texte
      </Dialog>,
    );
    const d = screen.getByRole('dialog', { name: 'Vendre ?' });
    expect(d).toHaveAttribute('aria-modal', 'true');
    expect(container.querySelector('.kl-scrim')).toBeInTheDocument();
  });
  it('inline renders without scrim and not modal', () => {
    const { container } = render(
      <Dialog inline title="T" confirmLabel="Ok">
        x
      </Dialog>,
    );
    expect(container.querySelector('.kl-scrim')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'false');
  });
  it('confirm and cancel fire their callbacks', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <Dialog title="T" confirmLabel="Vendre" onConfirm={onConfirm} onCancel={onCancel}>
        x
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Vendre' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('danger styles the confirm button; cancel label is configurable', () => {
    render(
      <Dialog danger title="T" confirmLabel="Détruire" cancelLabel="Garder">
        x
      </Dialog>,
    );
    expect(screen.getByRole('button', { name: 'Détruire' })).toHaveClass('kl-btn--danger');
    expect(screen.getByRole('button', { name: 'Garder' })).toBeInTheDocument();
  });
});
