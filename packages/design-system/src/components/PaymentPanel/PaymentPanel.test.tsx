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
    expect(onValidate).toHaveBeenCalledWith('cash', 19_270_000);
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
    expect(onValidate).toHaveBeenCalledWith('card', 19_270_000);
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
  it('F4: an over-long defaultReceived is bounded like the keypad, display and amount agree', () => {
    render(<PaymentPanel total={19_275_000} defaultReceived="999999999999" />);
    expect(screen.getByLabelText('Reçu')).toHaveTextContent('999999999 €');
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeEnabled();
    expect(screen.getByText('À rendre')).toBeInTheDocument();
  });
  it('F4: an invalid defaultReceived shows nothing instead of an unused amount', () => {
    render(<PaymentPanel total={19_275_000} defaultReceived="abc" />);
    expect(screen.getByLabelText('Reçu')).toHaveTextContent('0 €');
    expect(screen.getByRole('button', { name: 'Valider le ticket' })).toBeDisabled();
  });
  it('cheque: labelled method, banner with the amount, validates with cheque', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19_270_000} defaultMethod="cheque" onValidate={onValidate} />);
    expect(screen.getByRole('button', { name: 'Chèque' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/^Chèque de 19,27\s€$/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Reçu')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Chèque reçu' }));
    expect(onValidate).toHaveBeenCalledWith('cheque', 19_270_000);
  });
  it('card: states that the amount is typed on the stand-alone terminal', () => {
    render(<PaymentPanel total={19_270_000} defaultMethod="card" />);
    expect(screen.getByText(/pas relié à la caisse/)).toBeInTheDocument();
  });
  it('methods restricts the offered methods', () => {
    render(<PaymentPanel total={19_270_000} methods={['cash', 'card']} />);
    expect(screen.getByRole('button', { name: 'Espèces' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Carte' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chèque' })).not.toBeInTheDocument();
  });
  it('methods: a defaultMethod outside the list falls back to the first one', () => {
    render(<PaymentPanel total={19_270_000} methods={['card', 'cheque']} defaultMethod="cash" />);
    expect(screen.getByRole('button', { name: 'Carte' })).toHaveAttribute('aria-pressed', 'true');
  });
  it('a single method hides the selector', () => {
    render(<PaymentPanel total={19_270_000} methods={['cheque']} />);
    expect(screen.queryByRole('group', { name: 'Mode de paiement' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chèque reçu' })).toBeEnabled();
  });
  it('cash: onValidate receives the amount received, which may exceed the due amount', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19_270_000} defaultReceived="20" onValidate={onValidate} />);
    // change shown = received minus due
    expect(screen.getByText('0,73 €', { selector: 'output' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    expect(onValidate).toHaveBeenCalledWith('cash', 20_000_000);
  });
  it('cash: exact amount and card pass the amount due', async () => {
    const onValidate = vi.fn();
    render(<PaymentPanel total={19_270_000} defaultReceived="19,27" onValidate={onValidate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    expect(onValidate).toHaveBeenLastCalledWith('cash', 19_270_000);
    await userEvent.click(screen.getByRole('button', { name: 'Carte' }));
    await userEvent.click(screen.getByRole('button', { name: 'Paiement accepté' }));
    expect(onValidate).toHaveBeenLastCalledWith('card', 19_270_000);
  });
  it('keeps one-argument handlers working', async () => {
    const onValidate = vi.fn((m: string) => m);
    render(<PaymentPanel total={5_000_000} defaultReceived="5" onValidate={onValidate} />);
    await userEvent.click(screen.getByRole('button', { name: 'Valider le ticket' }));
    expect(onValidate.mock.calls[0]?.[0]).toBe('cash');
  });
});
