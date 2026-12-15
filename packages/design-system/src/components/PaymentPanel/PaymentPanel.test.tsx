import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PaymentPanel } from './PaymentPanel';

describe('PaymentPanel', () => {
  it('cash: validate is disabled while the amount received is missing', () => {
    render(<PaymentPanel total={19.27} />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
    expect(screen.getByText('Reste à payer')).toBeInTheDocument();
  });
  it('cash: validate enabled once enough is received and shows the change', () => {
    render(<PaymentPanel total={19.27} defaultReceived="20" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
    expect(screen.getByText('À rendre')).toBeInTheDocument();
    expect(screen.getByText('0,73 €')).toBeInTheDocument();
  });
  it('cash: short amount stays disabled and shows what is left', () => {
    render(<PaymentPanel total={19.27} defaultReceived="10" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
    expect(screen.getByText('9,27 €', { selector: 'output' })).toBeInTheDocument();
  });
  it('Compte juste fills the exact total', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19.27} onValidate={onValidate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Compte juste' }));
    const validate = screen.getByRole('button', { name: 'Valider le ticket' });
    expect(validate).toBeEnabled();
    await userEvent.click(validate);
    expect(onValidate).toHaveBeenCalledWith('cash');
  });
  it('typing on the numpad updates the amount received', async () => {
    render(<PaymentPanel total={5} />);
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
  });
  it('card: no numpad, validate always enabled and reports the method', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19.27} defaultMethod="card" onValidate={onValidate} />);
    expect(screen.getByText('Saisissez 19,27 € sur le TPE')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Paiement accepté' }));
    expect(onValidate).toHaveBeenCalledWith('card');
  });
  it('switches method with the segmented control', async () => {
    render(<PaymentPanel total={19.27} />);
    await userEvent.click(screen.getByRole('button', { name: 'Carte' }));
    expect(screen.getByRole('button', { name: 'Paiement accepté' })).toBeEnabled();
  });
});
