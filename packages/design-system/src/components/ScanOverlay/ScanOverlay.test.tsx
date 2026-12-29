import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ScanOverlay } from './ScanOverlay';

const props = { onClose: () => {}, onManualEntry: () => {} };

describe('ScanOverlay', () => {
  it('is a modal dialog, searching by default, with a reticle and no torch', () => {
    const { container } = render(<ScanOverlay {...props} />);
    expect(screen.getByRole('dialog', { name: 'Scanner un code' })).toHaveAttribute(
      'aria-modal',
      'true',
    );
    expect(screen.getByRole('dialog')).toHaveFocus();
    expect(screen.getByText('Recherche d’un code')).toBeInTheDocument();
    expect(screen.getByText('Placez le code dans le cadre')).toBeInTheDocument();
    expect(container.querySelector('.kl-scanov__reticle')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Lampe' })).toBeNull();
  });
  it.each([
    ['recognised', 'Code reconnu'],
    ['unknown', 'Code inconnu'],
    ['error', 'Lecture impossible'],
  ] as const)('status %s has a word, an icon and is announced politely', (status, word) => {
    const { container } = render(<ScanOverlay {...props} status={status} message="Détail" />);
    const live = container.querySelector('[aria-live="polite"]')!;
    expect(live).toHaveTextContent(word);
    expect(live).toHaveTextContent('Détail');
    expect(live.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('dialog')).toHaveAttribute('data-status', status);
  });
  it('shows the last result, the count and the actions', () => {
    const { container } = render(
      <ScanOverlay
        {...props}
        lastResult={{ title: 'Lentilles vertes', detail: '2 colis' }}
        count="3 lignes"
        actions={<button type="button">Créer la fiche</button>}
      />,
    );
    expect(container.querySelector('[aria-live]')).toHaveTextContent('Lentilles vertes');
    expect(screen.getByText('2 colis')).toBeInTheDocument();
    expect(screen.getByText('3 lignes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer la fiche' })).toBeInTheDocument();
  });
  it('toggles the torch and exposes its state', async () => {
    const onToggleTorch = vi.fn();
    const { rerender } = render(<ScanOverlay {...props} onToggleTorch={onToggleTorch} />);
    const torch = screen.getByRole('button', { name: 'Lampe' });
    expect(torch).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(torch);
    expect(onToggleTorch).toHaveBeenCalledTimes(1);
    rerender(<ScanOverlay {...props} torchOn onToggleTorch={onToggleTorch} />);
    expect(torch).toHaveAttribute('aria-pressed', 'true');
  });
  it('closes with the button and Escape, and offers manual entry', async () => {
    const onClose = vi.fn();
    const onManualEntry = vi.fn();
    render(<ScanOverlay onClose={onClose} onManualEntry={onManualEntry} />);
    await userEvent.click(screen.getByRole('button', { name: 'Fermer le scan' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByRole('button', { name: 'Saisir le code' }));
    expect(onManualEntry).toHaveBeenCalledTimes(1);
  });
  it('traps focus and gives it back on close', async () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { unmount } = render(<ScanOverlay {...props} />);
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Saisir le code' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Fermer le scan' })).toHaveFocus();
    unmount();
    expect(opener).toHaveFocus();
    opener.remove();
  });
  it('camera error: alert text, no reticle, manual entry kept', () => {
    const { container } = render(
      <ScanOverlay {...props} cameraState="error" cameraError="Caméra refusée" />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Caméra refusée');
    expect(container.querySelector('.kl-scanov__reticle')).toBeNull();
    expect(screen.getByRole('button', { name: 'Saisir le code' })).toBeEnabled();
  });
  it('inline is not modal, and labels can be overridden', () => {
    render(<ScanOverlay {...props} inline labels={{ title: 'Scan', manual: 'Clavier' }} />);
    expect(screen.getByRole('dialog', { name: 'Scan' })).toHaveAttribute('aria-modal', 'false');
    expect(screen.getByRole('button', { name: 'Clavier' })).toBeInTheDocument();
  });
});
