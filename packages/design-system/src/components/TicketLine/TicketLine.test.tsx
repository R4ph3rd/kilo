import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TicketLine } from './TicketLine';

describe('TicketLine', () => {
  it('renders the line and removes it', async () => {
    const onRemove = vi.fn();
    render(
      <TicketLine
        name="Lentilles vertes"
        detail="0,742 kg × 6,30 €/kg"
        total={4_670_000}
        onRemove={onRemove}
      />,
    );
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Annuler la ligne Lentilles vertes' }),
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
  it('voided: struck line, badge, no remove button', () => {
    const { container } = render(
      <TicketLine name="Œufs x6" detail="1 × 3,20 €" total={3_200_000} voided />,
    );
    expect(container.firstChild).toHaveClass('is-void');
    expect(screen.getByText('Annulée')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
