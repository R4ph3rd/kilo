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
});
