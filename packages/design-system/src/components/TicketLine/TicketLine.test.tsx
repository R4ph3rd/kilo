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
  it('cancelled line is excluded from the panel total (see TicketPanel) and keeps its amount visible', () => {
    render(<TicketLine name="Œufs x6" detail="1 × 3,20 €" total={3_200_000} voided />);
    expect(screen.getByText('3,20 €')).toBeInTheDocument();
  });
  it('shows the line discount', () => {
    render(<TicketLine name="Riz" detail="1 × 4,00 €" total={3_500_000} discount={500_000} />);
    expect(screen.getByText('Remise −0,50 €')).toBeInTheDocument();
  });
  it('hides a discount that rounds to 0,00 €', () => {
    render(<TicketLine name="Riz" detail="1 × 4,00 €" total={4_000_000} discount={4_999} />);
    expect(screen.queryByText(/Remise/)).not.toBeInTheDocument();
  });
  it('bulk line: tare, net weight and origin are shown exactly as given', () => {
    render(
      <TicketLine
        name="Lentilles vertes"
        detail="0,742 kg × 6,30 €/kg"
        total={4_670_000}
        tare="0,412"
        net="0,742"
        origin="France"
      />,
    );
    expect(screen.getByText('Tare 0,412 kg · Net 0,742 kg · Origine : France')).toBeInTheDocument();
  });
  it('a tare of 0,000 is still shown (a weight is a fact, not an absence)', () => {
    render(<TicketLine name="P" detail="d" total={1_000_000} tare="0,000" net="1,000" />);
    expect(screen.getByText('Tare 0,000 kg · Net 1,000 kg')).toBeInTheDocument();
  });
});
