import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReadyState } from './ReadyState';

describe('ReadyState', () => {
  it('shows the heading, text, details and a focused primary action', async () => {
    const onAction = vi.fn();
    render(
      <ReadyState
        title="Tout est prêt"
        actionLabel="Ouvrir la caisse"
        onAction={onAction}
        details="Sauvegardes dans Documents."
      >
        Votre magasin est installé.
      </ReadyState>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Tout est prêt' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Tout est prêt' })).toBeInTheDocument();
    expect(screen.getByText('Sauvegardes dans Documents.')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Ouvrir la caisse' });
    expect(button).toHaveFocus();
    expect(button).toHaveClass('kl-btn--primary');
    expect(button).toHaveAccessibleDescription('Tout est prêt Votre magasin est installé.');
    await userEvent.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(1);
  });
  it('blocks the action while it runs', async () => {
    const onAction = vi.fn();
    render(
      <ReadyState title="Prêt" actionLabel="Ouvrir" onAction={onAction} actionDisabled>
        Texte
      </ReadyState>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(onAction).not.toHaveBeenCalled();
  });
});
