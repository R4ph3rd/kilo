import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DayClose } from './DayClose';

const base = {
  date: '15/12/2026',
  sales: 86,
  lines: [
    ['Espèces', 412.3],
    ['Carte', 1038.75],
  ] as [string, number][],
  expected: 562.3,
};
describe('DayClose', () => {
  it('totals the payment lines and shows the ticket count', () => {
    render(<DayClose {...base} counted={562.3} />);
    expect(
      screen.getByRole('heading', { name: /Clôture journalière \(Z\) · 15\/12\/2026/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('86 tickets')).toBeInTheDocument();
    expect(screen.getByText('1 451,05 €')).toBeInTheDocument();
  });
  it('no gap: success banner', () => {
    render(<DayClose {...base} counted={562.3} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun écart de caisse');
  });
  it('gap: warning banner with the signed amount', () => {
    render(<DayClose {...base} counted={560.3} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Écart de caisse : \S2,00 €/);
  });
  it('closes the day', async () => {
    const onClose = vi.fn();
    render(<DayClose {...base} counted={562.3} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clôturer la journée' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
