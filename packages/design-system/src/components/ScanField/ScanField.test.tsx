import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
});
