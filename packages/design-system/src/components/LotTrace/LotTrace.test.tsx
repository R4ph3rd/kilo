import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LotTrace } from './LotTrace';

const events = [
  { type: 'reception', label: 'Réception bon BL-5521', when: '02/12 · 08:40', qty: '+20 kg' },
  { type: 'sale', label: 'Ticket 0097', when: '03/12 · 11:12', qty: '−0,742 kg' },
  { type: 'loss', label: 'Perte (sac percé)', when: '05/12 · 18:30', qty: '−0,300 kg' },
] as const;
describe('LotTrace', () => {
  it('shows the lot header and every event in order', () => {
    render(
      <LotTrace
        lot="L2411-07"
        product="Lentilles vertes"
        supplier="Biovrac Ouest"
        received="02/12"
        events={[...events]}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Lot L2411-07' })).toBeInTheDocument();
    expect(
      screen.getByText('Lentilles vertes · Biovrac Ouest · reçu le 02/12'),
    ).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveClass('is-reception');
    expect(items[2]).toHaveClass('is-loss');
    expect(screen.getByText('−0,742 kg')).toBeInTheDocument();
  });
  it('exports', async () => {
    const onExport = vi.fn();
    render(
      <LotTrace lot="L" product="P" supplier="S" received="r" events={[]} onExport={onExport} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Exporter' }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });
});
