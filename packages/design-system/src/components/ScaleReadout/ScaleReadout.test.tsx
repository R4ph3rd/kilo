import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { formatGrams, ScaleReadout } from './ScaleReadout';

describe('ScaleReadout', () => {
  it('shows the weight untouched, price per kilo and total', () => {
    render(
      <ScaleReadout
        product="Lentilles vertes"
        weight="0,742"
        pricePerKg={6_300_000}
        total={4_670_000}
      />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toBeInTheDocument();
    expect(screen.getByText(/0,742/, { selector: 'output' })).toBeInTheDocument();
    expect(screen.getByText('Poids stable')).toBeInTheDocument();
    expect(screen.getByText('4,67 €')).toBeInTheDocument();
    expect(screen.getByText('0,000 kg')).toBeInTheDocument();
  });
  it('without onWeightDoubleClick the value is not focusable', () => {
    render(<ScaleReadout product="P" weight="1,000" pricePerKg={1_000_000} />);
    const out = screen.getByText(/1,000/, { selector: 'output' });
    expect(out).not.toHaveAttribute('tabindex');
    expect(out).not.toHaveAttribute('role');
  });
  it('onWeightDoubleClick: double-click and Enter trigger it, value is focusable', async () => {
    const fn = vi.fn();
    render(
      <ScaleReadout product="P" weight="1,000" pricePerKg={1_000_000} onWeightDoubleClick={fn} />,
    );
    const out = screen.getByRole('button', { name: /1,000/ });
    expect(out).toHaveAttribute('tabindex', '0');
    await userEvent.dblClick(out);
    expect(fn).toHaveBeenCalledTimes(1);
    out.focus();
    await userEvent.keyboard('{Enter}');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('adds to ticket when stable', async () => {
    const onAdd = vi.fn();
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        onAdd={onAdd}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter au ticket' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });
  it('unstable: add is disabled and total hidden', () => {
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        stable={false}
        onAdd={() => {}}
        tare="0,412"
      />,
    );
    expect(screen.getByRole('button', { name: 'Ajouter au ticket' })).toBeDisabled();
    expect(screen.getByText('En cours de pesée')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('0,412 kg')).toBeInTheDocument();
  });
  it('settling state: distinct badge and data-state, add disabled, total hidden', () => {
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        state="settling"
        onAdd={() => {}}
      />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toHaveAttribute(
      'data-state',
      'settling',
    );
    expect(screen.getByText('En cours de pesée')).toBeInTheDocument();
    expect(screen.getByText('Attendez que le poids se stabilise.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajouter au ticket' })).toBeDisabled();
    expect(screen.getByText('1,000', { selector: 'output' })).toBeInTheDocument();
  });
  it('disconnected state: own badge, no weight, hint, add disabled and never fires', async () => {
    const onAdd = vi.fn();
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        state="disconnected"
        onAdd={onAdd}
      />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toHaveAttribute(
      'data-state',
      'disconnected',
    );
    expect(screen.getByText('Balance déconnectée')).toBeInTheDocument();
    expect(screen.queryByText('En cours de pesée')).not.toBeInTheDocument();
    expect(screen.getByText(/Aucune pesée reçue/)).toBeInTheDocument();
    expect(screen.queryByText('1,000')).not.toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Ajouter au ticket' });
    expect(add).toBeDisabled();
    await userEvent.click(add);
    expect(onAdd).not.toHaveBeenCalled();
  });
  it('stable has no hint and data-state stable; legacy stable=false is settling', () => {
    const { rerender } = render(
      <ScaleReadout product="P" weight="1,000" pricePerKg={1_000_000} total={1_000_000} />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toHaveAttribute('data-state', 'stable');
    expect(screen.queryByText(/Attendez|Aucune pesée/)).not.toBeInTheDocument();
    rerender(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        stable={false}
      />,
    );
    expect(screen.getByRole('region', { name: 'Balance' })).toHaveAttribute(
      'data-state',
      'settling',
    );
  });
  it('invariant 4: grams are shown exactly, with no rounding', () => {
    render(
      <ScaleReadout
        product="P"
        grams={742}
        tareGrams={412}
        pricePerKg={6_300_000}
        total={4_670_000}
      />,
    );
    expect(screen.getByText('0,742', { selector: 'output' })).toBeInTheDocument();
    expect(screen.getByText('0,412 kg')).toBeInTheDocument();
  });
  it('formatGrams is exact for every boundary and rejects non-integers', () => {
    expect(formatGrams(0)).toBe('0,000');
    expect(formatGrams(1)).toBe('0,001');
    expect(formatGrams(999)).toBe('0,999');
    expect(formatGrams(1000)).toBe('1,000');
    expect(formatGrams(1215)).toBe('1,215');
    expect(formatGrams(12_005)).toBe('12,005');
    expect(() => formatGrams(742.5)).toThrow(TypeError);
    expect(() => formatGrams(-1)).toThrow(TypeError);
  });
});

describe('ScaleReadout action', () => {
  it('uses a custom action label', () => {
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        onAdd={() => {}}
        actionLabel="Imprimer l’étiquette"
      />,
    );
    expect(screen.getByRole('button', { name: 'Imprimer l’étiquette' })).toBeEnabled();
  });
  it('defaults to Ajouter au ticket', () => {
    render(
      <ScaleReadout
        product="P"
        weight="1,000"
        pricePerKg={1_000_000}
        total={1_000_000}
        onAdd={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Ajouter au ticket' })).toBeInTheDocument();
  });
  it('hides the button without onAdd', () => {
    render(<ScaleReadout product="P" weight="1,000" pricePerKg={1_000_000} total={1_000_000} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('puts an icon-only manual entry button next to the weight, inside the reading row', async () => {
    const onManualEntry = vi.fn();
    const { container } = render(
      <ScaleReadout
        product="Riz"
        grams={742}
        pricePerKg={6_300_000}
        onManualEntry={onManualEntry}
      />,
    );
    const btn = screen.getByRole('button', { name: 'Saisir le poids' });
    expect(btn).toHaveTextContent('');
    const row = container.querySelector('.kl-scale__reading')!;
    expect(row).toContainElement(btn);
    expect(row.querySelector('output')).toBeInTheDocument();
    await userEvent.click(btn);
    expect(onManualEntry).toHaveBeenCalledTimes(1);
  });
  it('renders no manual entry button without onManualEntry', () => {
    render(<ScaleReadout product="Riz" grams={742} pricePerKg={6_300_000} />);
    expect(screen.queryByRole('button', { name: 'Saisir le poids' })).toBeNull();
  });
});
