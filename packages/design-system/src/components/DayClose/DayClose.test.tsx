import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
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
  it('shows the close button when onClose is given', () => {
    render(<DayClose {...base} counted={562_300_000} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Clôturer la journée' })).toBeInTheDocument();
  });
  it('hides the close button when onClose is absent (Z not due or already closed)', () => {
    render(<DayClose {...base} counted={562_300_000} />);
    expect(screen.queryByRole('button', { name: 'Clôturer la journée' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Clôture journalière/ })).toBeInTheDocument();
  });
  it('F3: equal displayed amounts never come with a gap', () => {
    render(<DayClose {...base} expected={1_005_000} counted={1_010_000} />);
    expect(screen.getAllByText('1,01 €')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun écart de caisse');
    expect(screen.queryByText(/Écart de caisse :/)).not.toBeInTheDocument();
  });
  it('F3: the gap is the difference of the displayed amounts', () => {
    // 0,99 displayed (989 999 micros -> 0,99) against 1,01: a 2 cent gap, not 2,001 micros of noise.
    render(<DayClose {...base} expected={989_999} counted={1_010_000} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Écart de caisse : \S?0,02 €/);
  });
  it('small gap is a warning, a large gap is a danger alert with the word important', () => {
    const { rerender } = render(<DayClose {...base} counted={560_300_000} />);
    expect(screen.getByRole('status')).toHaveTextContent('Écart de caisse');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<DayClose {...base} counted={540_000_000} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Écart de caisse important : \S22,30 €/);
  });
  it('gapDangerAt moves the severity threshold', () => {
    render(<DayClose {...base} counted={560_300_000} gapDangerAt={1_000_000} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Écart de caisse important');
  });
  it('a surplus is positive and says so', () => {
    render(<DayClose {...base} counted={564_300_000} />);
    expect(screen.getByRole('status')).toHaveTextContent(/Écart de caisse : 2,00 €/);
    expect(screen.getByText(/plus d’espèces que prévu/)).toBeInTheDocument();
  });
  it('shows a row per VAT rate with a total', () => {
    render(
      <DayClose
        {...base}
        counted={562_300_000}
        vat={[
          { rate: '5,5 %', base: 1_000_000_000, tax: 55_000_000 },
          { rate: '20 %', base: 200_000_000, tax: 40_000_000 },
        ]}
      />,
    );
    const block = screen.getByRole('region', { name: 'TVA par taux' });
    expect(block).toHaveTextContent('5,5 %');
    expect(block).toHaveTextContent('20 %');
    expect(block).toHaveTextContent('1 000,00 €');
    expect(block).toHaveTextContent('95,00 €');
  });
  it('hides the VAT block when no rows are given', () => {
    render(<DayClose {...base} counted={562_300_000} />);
    expect(screen.queryByRole('region', { name: 'TVA par taux' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Paiements par mode' })).toBeInTheDocument();
  });
  it('counted-cash entry: keypad reports integer micro-euros, gap follows', async () => {
    function Harness() {
      const [c, setC] = useState(0);
      return <DayClose {...base} expected={20_000_000} counted={c} onCountedChange={setC} />;
    }
    render(<Harness />);
    expect(
      screen.getByText(/Écart de caisse|Aucun écart/, { selector: 'strong' }),
    ).toHaveTextContent(/Écart de caisse important : \S20,00 €/);
    await userEvent.click(screen.getByRole('button', { name: '2' }));
    await userEvent.click(screen.getByRole('button', { name: '0' }));
    expect(
      screen.getByText(/Écart de caisse|Aucun écart/, { selector: 'strong' }),
    ).toHaveTextContent('Aucun écart de caisse');
    await userEvent.click(screen.getByRole('button', { name: ',' }));
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    expect(
      screen.getByText(/Écart de caisse|Aucun écart/, { selector: 'strong' }),
    ).toHaveTextContent(/Écart de caisse : 0,50 €/);
  });
  it('no keypad without onCountedChange', () => {
    render(<DayClose {...base} counted={562_300_000} />);
    expect(screen.queryByRole('button', { name: '7' })).not.toBeInTheDocument();
  });
  describe('split layout and labels (K-DSY-036)', () => {
    it('stack is the default: no two-column grid', () => {
      const { container } = render(<DayClose {...base} counted={0} onCountedChange={() => {}} />);
      expect(container.querySelector('.kl-card')).toHaveAttribute('data-layout', 'stack');
      expect(container.querySelector('.kl-grid')).toBeNull();
    });
    it('split: figures on the left, keypad on the right, banner and button below', () => {
      const { container } = render(
        <DayClose
          {...base}
          layout="split"
          counted={0}
          onCountedChange={() => {}}
          onClose={() => {}}
        />,
      );
      const grid = container.querySelector('.kl-grid') as HTMLElement;
      expect(grid).not.toBeNull();
      const [left, right] = Array.from(grid.children) as HTMLElement[];
      expect(left).toContainElement(screen.getByRole('region', { name: 'Paiements par mode' }));
      expect(left).toContainElement(screen.getByRole('region', { name: 'Espèces en caisse' }));
      expect(right).toContainElement(screen.getByRole('button', { name: '7' }));
      expect(grid).not.toContainElement(
        screen.getByText(/Écart de caisse/, { selector: 'strong' }),
      );
      expect(grid).not.toContainElement(
        screen.getByRole('button', { name: 'Clôturer la journée' }),
      );
    });
    it('split keeps the same gap rule, banner and keypad behaviour', async () => {
      function Harness() {
        const [c, setC] = useState(0);
        return (
          <DayClose
            {...base}
            layout="split"
            expected={20_000_000}
            counted={c}
            onCountedChange={setC}
          />
        );
      }
      render(<Harness />);
      expect(screen.getByRole('alert')).toHaveTextContent(/Écart de caisse important : \S20,00 €/);
      await userEvent.click(screen.getByRole('button', { name: '2' }));
      await userEvent.click(screen.getByRole('button', { name: '0' }));
      expect(
        screen.getByText(/Écart de caisse|Aucun écart/, { selector: 'strong' }),
      ).toHaveTextContent('Aucun écart de caisse');
    });
    it('split without keypad (closed or not due) shows no keypad and no button', () => {
      render(<DayClose {...base} layout="split" counted={562_300_000} />);
      expect(screen.queryByRole('button', { name: '7' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Clôturer la journée' })).not.toBeInTheDocument();
    });
    it('labels override the copy with placeholders', () => {
      render(
        <DayClose
          {...base}
          counted={560_300_000}
          onClose={() => {}}
          labels={{
            title: 'Z du {date}',
            tickets: '{count} ventes',
            gapSome: 'Gap {gap}',
            close: 'Fermer',
            payments: 'Règlements',
          }}
        />,
      );
      expect(screen.getByRole('heading', { name: 'Z du 15/12/2026' })).toBeInTheDocument();
      expect(screen.getByText('86 ventes')).toBeInTheDocument();
      expect(screen.getByText(/Gap/, { selector: 'strong' })).toHaveTextContent(/Gap \S2,00 €/);
      expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Règlements' })).toBeInTheDocument();
    });
  });
});
