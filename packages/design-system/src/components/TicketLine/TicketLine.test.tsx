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
  it('selectable: a button reflects and reports selection', async () => {
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <TicketLine name="Riz" detail="1 × 4,00 €" total={4_000_000} onSelect={onSelect} />,
    );
    const btn = screen.getByRole('button', { name: /Riz/, pressed: false });
    await userEvent.click(btn);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(container.firstChild).not.toHaveClass('is-selected');
    rerender(
      <TicketLine name="Riz" detail="1 × 4,00 €" total={4_000_000} onSelect={onSelect} selected />,
    );
    expect(screen.getByRole('button', { name: /Riz/, pressed: true })).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('is-selected');
  });
  it('selectable: keyboard Enter and Space select', async () => {
    const onSelect = vi.fn();
    render(<TicketLine name="Riz" detail="d" total={4_000_000} onSelect={onSelect} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: /Riz/, pressed: false })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
  it('actions show only while selected', () => {
    const { rerender } = render(
      <TicketLine
        name="Riz"
        detail="d"
        total={1_000_000}
        onSelect={() => {}}
        actions={<span>Remise</span>}
      />,
    );
    expect(screen.queryByText('Remise')).not.toBeInTheDocument();
    rerender(
      <TicketLine
        name="Riz"
        detail="d"
        total={1_000_000}
        onSelect={() => {}}
        selected
        actions={<span>Remise</span>}
      />,
    );
    expect(screen.getByText('Remise')).toBeInTheDocument();
  });
  it('a voided line is not selectable', () => {
    render(
      <TicketLine name="Œufs" detail="d" total={1_000_000} voided selected onSelect={() => {}} />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
  it('without onSelect nothing changes: no pressed button', () => {
    render(<TicketLine name="Riz" detail="d" total={1_000_000} />);
    expect(screen.queryByRole('button', { pressed: false })).not.toBeInTheDocument();
  });
  it('marker: amber badge with icon, hidden on a cancelled line', () => {
    const base = { name: 'Lentilles', detail: '1 × 2,00 €', total: 2_000_000 };
    const { rerender } = render(<TicketLine {...base} marker="Contrôle de stock" />);
    const m = screen.getByText('Contrôle de stock');
    expect(m).toHaveClass('kl-badge', 'kl-tone-amber');
    expect(m.querySelector('svg')).not.toBeNull();
    rerender(<TicketLine {...base} marker="Contrôle de stock" voided />);
    expect(screen.queryByText('Contrôle de stock')).not.toBeInTheDocument();
  });
  it('no marker by default', () => {
    render(<TicketLine name="A" detail="d" total={1_000_000} />);
    expect(document.querySelector('.kl-line__marker')).toBeNull();
  });
});

describe('TicketLine quantity', () => {
  it('shows a prominent quantity pill when given, none otherwise', () => {
    const { rerender } = render(
      <TicketLine name="Pommes" detail="2,10 €/pièce" total={6_300_000} quantity="×3" />,
    );
    expect(screen.getByTestId('line-qty')).toHaveTextContent('×3');
    rerender(<TicketLine name="Pommes" detail="x" total={6_300_000} />);
    expect(screen.queryByTestId('line-qty')).toBeNull();
  });
});
