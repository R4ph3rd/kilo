import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SyncStatus } from './SyncStatus';

describe('SyncStatus', () => {
  it('synced by default', () => {
    render(<SyncStatus />);
    expect(screen.getByRole('status')).toHaveTextContent('Synchronisé');
  });
  it('syncing', () => {
    render(<SyncStatus state="syncing" />);
    expect(screen.getByRole('status')).toHaveTextContent('Synchronisation…');
  });
  it('offline shows the pending count', () => {
    render(<SyncStatus state="offline" pending={7} />);
    expect(screen.getByRole('status')).toHaveTextContent('Hors ligne · 7 en attente');
    expect(screen.getByRole('status')).toHaveClass('kl-tone-amber');
  });
  it('outdated: warning tone, alert icon, default text, no count at zero', () => {
    render(<SyncStatus state="outdated" />);
    const status = screen.getByRole('status');
    expect(status).toHaveClass('kl-tone-amber', 'kl-sync--outdated');
    expect(status.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(status.querySelector('.kl-sync__wide')).toHaveTextContent('Mise à jour nécessaire');
    expect(status.querySelector('.kl-sync__narrow')).toHaveTextContent(/^Mise à jour$/);
    expect(status).not.toHaveTextContent('en attente');
  });
  it('outdated keeps the pending count visible', () => {
    render(<SyncStatus state="outdated" pending={12} />);
    expect(screen.getByRole('status')).toHaveTextContent('· 12 en attente');
  });
  it('announces the change to outdated through the same status region', () => {
    const { rerender } = render(<SyncStatus state="offline" pending={12} />);
    const status = screen.getByRole('status');
    rerender(<SyncStatus state="outdated" pending={12} />);
    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Mise à jour nécessaire');
  });
  it.each(['synced', 'syncing', 'offline', 'outdated'] as const)(
    '%s text and pending text can be overridden',
    (state) => {
      render(
        <SyncStatus
          state={state}
          pending={2}
          labels={{ [state]: 'Libellé' }}
          pendingLabel={(n) => `${n} waiting`}
        />,
      );
      const counted = state === 'offline' || state === 'outdated';
      expect(screen.getByRole('status').textContent).toBe(
        counted ? 'Libellé · 2 waiting' : 'Libellé',
      );
    },
  );
});
