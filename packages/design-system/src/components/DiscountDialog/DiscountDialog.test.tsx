import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DiscountDialog, type DiscountMode } from './DiscountDialog';

const noop = () => {};
const base = { mode: 'percent' as const, onModeChange: noop, onValueChange: noop, inline: true };

describe('DiscountDialog', () => {
  it('is a labelled dialog with the two modes and a keypad in %', () => {
    render(<DiscountDialog {...base} value="10" preview={1_930_000} />);
    expect(screen.getByRole('dialog', { name: 'Remise sur le ticket' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pourcentage' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Montant' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByLabelText('Remise en pourcentage')).toHaveTextContent('10 %');
  });
  it('amount mode uses euros', () => {
    render(<DiscountDialog {...base} mode="amount" value="2,50" preview={2_500_000} />);
    expect(screen.getByLabelText('Remise en euros')).toHaveTextContent('2,50 €');
  });
  it('confirm carries the previewed amount and fires', async () => {
    const onConfirm = vi.fn();
    render(<DiscountDialog {...base} value="10" preview={1_930_000} onConfirm={onConfirm} />);
    expect(screen.getByText(/Remise appliquée : −1,93\s€/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Appliquer −1,93\s€$/ }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  it('empty or zero entry disables confirmation', () => {
    const { rerender } = render(<DiscountDialog {...base} value="" />);
    expect(screen.getByRole('button', { name: 'Appliquer la remise' })).toBeDisabled();
    rerender(<DiscountDialog {...base} value="0" preview={0} />);
    expect(screen.getByRole('button', { name: 'Appliquer la remise' })).toBeDisabled();
  });
  it('error blocks confirmation and states the way out', () => {
    render(<DiscountDialog {...base} value="45" error="Remise maximale : 30 %" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Remise maximale : 30 %');
    expect(screen.getByRole('button', { name: /Appliquer/ })).toBeDisabled();
    expect(screen.queryByText(/Remise appliquée/)).not.toBeInTheDocument();
  });
  it('reports mode and value changes, and cancel', async () => {
    const onModeChange = vi.fn();
    const onValueChange = vi.fn();
    const onCancel = vi.fn();
    render(
      <DiscountDialog
        {...base}
        value=""
        onModeChange={onModeChange}
        onValueChange={onValueChange}
        onCancel={onCancel}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Montant' }));
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onModeChange).toHaveBeenCalledWith('amount');
    expect(onValueChange).toHaveBeenCalledWith('5');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('percent keypad stops at three integer digits', async () => {
    function H() {
      const [v, setV] = useState('');
      const [m, setM] = useState<DiscountMode>('percent');
      return <DiscountDialog inline mode={m} onModeChange={setM} value={v} onValueChange={setV} />;
    }
    render(<H />);
    for (let i = 0; i < 5; i++) await userEvent.click(screen.getByRole('button', { name: '9' }));
    expect(screen.getByLabelText('Remise en pourcentage')).toHaveTextContent('999 %');
  });
  it('modal form renders inside a scrim', () => {
    const { container } = render(
      <DiscountDialog mode="percent" value="" onModeChange={noop} onValueChange={noop} />,
    );
    expect(container.querySelector('.kl-scrim')).not.toBeNull();
  });
});
