import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HeldTicketList } from './HeldTicketList';

const tickets = [
  { id: 't1', number: '0147', lines: 3, total: 19_270_000, heldAt: '10:42' },
  { id: 't2', number: '0149', lines: 1, total: 4_900_000, heldAt: '10:51' },
];
describe('HeldTicketList', () => {
  it('lists tickets in the given order with number, lines, time and total', () => {
    render(<HeldTicketList tickets={tickets} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Ticket 0147');
    expect(rows[0]).toHaveTextContent('3 lignes · en attente depuis 10:42');
    expect(rows[0]).toHaveTextContent('19,27 €');
    expect(rows[1]).toHaveTextContent('Ticket 0149');
  });
  it('resumes and cancels with the ticket id', async () => {
    const onResume = vi.fn();
    const onCancelTicket = vi.fn();
    render(
      <HeldTicketList tickets={tickets} onResume={onResume} onCancelTicket={onCancelTicket} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre le ticket 0149' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler le ticket 0147' }));
    expect(onResume).toHaveBeenCalledWith('t2');
    expect(onCancelTicket).toHaveBeenCalledWith('t1');
  });
  it('resumeDisabled disables resume but not cancel', () => {
    render(<HeldTicketList tickets={tickets} resumeDisabled />);
    expect(screen.getByRole('button', { name: 'Reprendre le ticket 0147' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler le ticket 0147' })).toBeEnabled();
  });
  it('empty state', () => {
    render(<HeldTicketList tickets={[]} />);
    expect(screen.getByText('Aucun ticket en attente')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
  it('passes data-testid', () => {
    render(<HeldTicketList tickets={tickets} data-testid="held" />);
    expect(screen.getByTestId('held')).toBeInTheDocument();
  });
});
