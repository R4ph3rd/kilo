import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PrintQueueItem } from './PrintQueueItem';

const props = { product: 'Lentilles vertes', type: 'Bac', reason: 'nouveau prix' };
describe('PrintQueueItem', () => {
  it('pending: primary Imprimer button and À imprimer badge', async () => {
    const onPrint = vi.fn();
    render(<PrintQueueItem {...props} onPrint={onPrint} />);
    expect(screen.getByText('À imprimer')).toBeInTheDocument();
    expect(screen.getByText('Bac · nouveau prix')).toBeInTheDocument();
    const b = screen.getByRole('button', { name: 'Imprimer' });
    expect(b).toHaveClass('kl-btn--primary');
    await userEvent.click(b);
    expect(onPrint).toHaveBeenCalledTimes(1);
  });
  it('printed: Réimprimer secondary', () => {
    render(<PrintQueueItem {...props} status="printed" copies={12} />);
    expect(screen.getByText('Imprimée')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Réimprimer' })).toHaveClass('kl-btn--secondary');
    expect(screen.getByRole('group', { name: 'Exemplaires' })).toHaveTextContent('12');
  });
  it('error: Réessayer', () => {
    render(<PrintQueueItem {...props} status="error" />);
    expect(screen.getByText('Échec')).toHaveClass('kl-tone-danger');
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
  });
  it('copies cannot go below 1', () => {
    render(<PrintQueueItem {...props} copies={1} />);
    expect(screen.getByRole('button', { name: 'Diminuer' })).toBeDisabled();
  });
  it('blocked: shows the reason, an amber badge and no print action', () => {
    render(<PrintQueueItem {...props} blocked="Prix à valider" />);
    expect(screen.getByText('Prix à valider')).toBeInTheDocument();
    expect(screen.getByText('Bloquée')).toHaveClass('kl-tone-amber');
    for (const n of ['Imprimer', 'Réimprimer', 'Réessayer']) {
      expect(screen.queryByRole('button', { name: n })).not.toBeInTheDocument();
    }
  });
  it('blocked wins over status', () => {
    render(<PrintQueueItem {...props} status="error" blocked="Prix à valider" />);
    expect(screen.queryByText('Échec')).not.toBeInTheDocument();
  });
  it('labels override the visible text', () => {
    render(<PrintQueueItem {...props} labels={{ pending: 'To print', print: 'Print' }} />);
    expect(screen.getByText('To print')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });
});

describe('PrintQueueItem copies', () => {
  it('controlled: shows copies and reports changes', async () => {
    const onCopiesChange = vi.fn();
    render(<PrintQueueItem {...props} copies={3} onCopiesChange={onCopiesChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    expect(onCopiesChange).toHaveBeenCalledWith(4);
    expect(screen.getByText('3')).toBeInTheDocument();
  });
  it('uncontrolled stepper still counts locally', async () => {
    render(<PrintQueueItem {...props} copies={2} />);
    await userEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    expect(screen.getByText('3')).toBeInTheDocument();
  });
  it('read only: count without stepper', () => {
    render(<PrintQueueItem {...props} copies={5} copiesReadOnly />);
    expect(screen.getByTestId('print-copies')).toHaveTextContent('Exemplaires : 5');
    expect(screen.queryByRole('button', { name: 'Augmenter' })).toBeNull();
  });
});
