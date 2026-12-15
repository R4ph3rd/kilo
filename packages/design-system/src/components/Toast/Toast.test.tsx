import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Toast } from './Toast';

describe('Toast', () => {
  it('renders the message as a status', () => {
    render(<Toast>Ticket 0148 mis en attente</Toast>);
    expect(screen.getByRole('status')).toHaveTextContent('Ticket 0148 mis en attente');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('fires the action', async () => {
    const onAction = vi.fn();
    render(
      <Toast actionLabel="Annuler" onAction={onAction}>
        Ok
      </Toast>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
