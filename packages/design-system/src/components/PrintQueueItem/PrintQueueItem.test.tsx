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
});
