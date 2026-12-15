import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ScanField } from './ScanField';

describe('ScanField', () => {
  it('idle prompt', () => {
    render(<ScanField />);
    expect(screen.getByText('Scannez le code du colis')).toBeInTheDocument();
  });
  it('matched shows the message', () => {
    const { container } = render(
      <ScanField state="matched" message="Lentilles vertes · sac de 10 kg" />,
    );
    expect(screen.getByText('Produit reconnu')).toBeInTheDocument();
    expect(screen.getByText('Lentilles vertes · sac de 10 kg')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('is-matched');
  });
  it('unknown has a default hint', () => {
    render(<ScanField state="unknown" code="FRN-88213" />);
    expect(screen.getByText('Code inconnu')).toBeInTheDocument();
    expect(screen.getByText('Associez-le à un produit ou créez une fiche.')).toBeInTheDocument();
    expect(screen.getByLabelText('Code scanné')).toHaveValue('FRN-88213');
  });
  it('calls onScan with the typed code on Enter', async () => {
    const onScan = vi.fn();
    render(<ScanField onScan={onScan} />);
    await userEvent.type(screen.getByLabelText('Code scanné'), '3760123450012{Enter}');
    expect(onScan).toHaveBeenCalledWith('3760123450012');
  });
  it('clears the input after a scan and keeps focus', async () => {
    render(<ScanField onScan={() => {}} />);
    const input = screen.getByLabelText('Code scanné');
    expect(input).toHaveFocus();
    await userEvent.type(input, '123{Enter}');
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
  });
  it('restores focus after a scan even if focus moved away', async () => {
    render(<ScanField onScan={() => {}} />);
    const input = screen.getByLabelText('Code scanné');
    await userEvent.type(input, '1{Enter}');
    (document.activeElement as HTMLElement).blur();
    await userEvent.type(input, '2{Enter}');
    expect(input).toHaveFocus();
  });
  it('autoFocus false leaves focus alone', () => {
    render(<ScanField autoFocus={false} />);
    expect(screen.getByLabelText('Code scanné')).not.toHaveFocus();
  });
  it('exposes the input through inputRef', () => {
    const ref = createRef<HTMLInputElement>();
    render(<ScanField inputRef={ref} />);
    expect(ref.current).toBe(screen.getByLabelText('Code scanné'));
  });
  it('labels override the copy', () => {
    render(<ScanField labels={{ idleTitle: 'Scan', inputLabel: 'Code' }} />);
    expect(screen.getByText('Scan')).toBeInTheDocument();
    expect(screen.getByLabelText('Code')).toBeInTheDocument();
  });
});
