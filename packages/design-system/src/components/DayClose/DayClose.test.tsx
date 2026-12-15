import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DayClose } from './DayClose';

const base = {
  date: '15/12/2026',
  sales: 86,
  lines: [
    ['Espèces', 412_300_000],
    ['Carte', 1_038_750_000],
  ] as [string, number][],
  expected: 562_300_000,
};
describe('DayClose', () => {
  it('totals the payment lines and shows the ticket count', () => {
    render(<DayClose {...base} counted={562_300_000} />);
    expect(
      screen.getByRole('heading', { name: /Clôture journalière \(Z\) · 15\/12\/2026/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('86 tickets')).toBeInTheDocument();
    expect(screen.getByText('1 451,05 €')).toBeInTheDocument();
  });
  it('total equals the sum of displayed lines for unaligned inputs, in production', () => {
    vi.stubEnv('PROD', true);
    try {
      render(
        <DayClose
          {...base}
          lines={[
            ['A', 1_005_000],
            ['B', 2_675_000],
            ['C', 145_000],
          ]}
          counted={562_300_000}
        />,
      );
      expect(screen.getByText('1,01 €')).toBeInTheDocument();
      expect(screen.getByText('2,68 €')).toBeInTheDocument();
      expect(screen.getByText('0,15 €')).toBeInTheDocument();
      expect(screen.getByText('86 tickets').nextElementSibling).toHaveTextContent(/^3,84\s€$/);
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('no gap: success banner', () => {
    render(<DayClose {...base} counted={562_300_000} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun écart de caisse');
  });
  it('gap: warning banner with the signed amount', () => {
    render(<DayClose {...base} counted={560_300_000} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Écart de caisse : \S2,00 €/);
  });
  it('closes the day', async () => {
    const onClose = vi.fn();
    render(<DayClose {...base} counted={562_300_000} onClose={onClose} />);
    await userEvent.click(screen.getByRole('button', { name: 'Clôturer la journée' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
