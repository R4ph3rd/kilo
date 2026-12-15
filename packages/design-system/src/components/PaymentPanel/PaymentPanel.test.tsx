import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PaymentPanel } from './PaymentPanel';

describe('PaymentPanel', () => {
  it('never throws on a 17-digit keypad entry', async () => {
    render(<PaymentPanel total={19_270_000} />);
    for (let i = 0; i < 17; i++) {
      await userEvent.click(screen.getByRole('button', { name: '9' }));
    }
    expect(screen.getByLabelText('Reçu')).toHaveTextContent('999999999 €');
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeInTheDocument();
  });
  it('cash: validate is disabled while the amount received is missing', () => {
    render(<PaymentPanel total={19_270_000} />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
    expect(screen.getByText('Reste à payer')).toBeInTheDocument();
  });
  it('cash: validate enabled once enough is received and shows the change', () => {
    render(<PaymentPanel total={19_270_000} defaultReceived="20" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
    expect(screen.getByText('À rendre')).toBeInTheDocument();
    expect(screen.getByText('0,73 €')).toBeInTheDocument();
  });
  it('cash: short amount stays disabled and shows what is left', () => {
    render(<PaymentPanel total={19_270_000} defaultReceived="10" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
    expect(screen.getByText('9,27 €', { selector: 'output' })).toBeInTheDocument();
  });
  it('Compte juste fills the exact total', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19_270_000} onValidate={onValidate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Compte juste' }));
    const validate = screen.getByRole('button', { name: 'Valider le ticket' });
    expect(validate).toBeEnabled();
    await userEvent.click(validate);
    expect(onValidate).toHaveBeenCalledWith('cash');
  });
  it('typing on the numpad updates the amount received', async () => {
    render(<PaymentPanel total={5_000_000} />);
    await userEvent.click(screen.getByRole('button', { name: '5' }));
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
  });
  it('card: no numpad, validate always enabled and reports the method', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19_270_000} defaultMethod="card" onValidate={onValidate} />);
    expect(screen.getByText('Saisissez 19,27 € sur le TPE')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Paiement accepté' }));
    expect(onValidate).toHaveBeenCalledWith('card');
  });
  it('switches method with the segmented control', async () => {
    render(<PaymentPanel total={19_270_000} />);
    await userEvent.click(screen.getByRole('button', { name: 'Carte' }));
    expect(screen.getByRole('button', { name: 'Paiement accepté' })).toBeEnabled();
  });
  it('parses the French comma into integer cents: exact amount is not short', () => {
    render(<PaymentPanel total={19_270_000} defaultReceived="19,27" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
    expect(screen.getByText('0,00 €', { selector: 'output' })).toBeInTheDocument();
  });
  it('one cent short stays disabled', () => {
    render(<PaymentPanel total={19_270_000} defaultReceived="19,26" />);
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
    expect(screen.getByText('0,01 €', { selector: 'output' })).toBeInTheDocument();
  });
  it('quick amounts fill integer cents', async () => {
    render(<PaymentPanel total={19_270_000} />);
    await userEvent.click(screen.getByRole('button', { name: /^20,00\s€$/ }));
    expect(screen.getByText('0,73 €', { selector: 'output' })).toBeInTheDocument();
  });
});
