import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TopBar } from './TopBar';

describe('TopBar', () => {
  it('renders title, store, user and sync state', () => {
    render(
      <TopBar
        title="Caisse"
        store="Épicerie du Marché"
        user="Camille"
        sync="offline"
        pending={3}
      />,
    );
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByText('Caisse')).toBeInTheDocument();
    expect(screen.getByText('Épicerie du Marché')).toBeInTheDocument();
    expect(screen.getByText('Camille')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Hors ligne · 3 en attente');
  });
  it('renders children in the middle slot', () => {
    render(
      <TopBar title="T">
        <span>milieu</span>
      </TopBar>,
    );
    expect(screen.getByText('milieu')).toBeInTheDocument();
  });
  it('passes the outdated state and its texts to SyncStatus', () => {
    render(
      <TopBar
        title="Caisse"
        sync="outdated"
        pending={4}
        syncLabels={{ outdated: 'Update required' }}
        syncPendingLabel={(n) => `${n} queued`}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe('Update required · 4 queued');
  });
});
