import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReceptionLine } from './ReceptionLine';

const props = { product: 'Lentilles vertes', packaging: 'Sac de 10 kg · Biovrac Ouest' };
describe('ReceptionLine', () => {
  it('renders fields with initial values and the match badge', () => {
    render(
      <ReceptionLine
        {...props}
        lot="L2411-07"
        dlc="30/11/2027"
        origin="France"
        price="38,00"
        packs={2}
      />,
    );
    expect(screen.getByLabelText('N° de lot')).toHaveValue('L2411-07');
    expect(screen.getByLabelText('DLC / DDM')).toHaveValue('30/11/2027');
    expect(screen.getByLabelText('Origine')).toHaveValue('France');
    expect(screen.getByLabelText('Prix du colis HT')).toHaveValue('38,00');
    expect(screen.getByText('Code connu')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Nombre de colis' })).toHaveTextContent('2');
  });
  it('flags prefilled fields as read from the code', () => {
    render(<ReceptionLine {...props} prefilled={['lot', 'dlc']} />);
    expect(screen.getAllByText('Lu dans le code')).toHaveLength(2);
  });
  it('shows errors for lot and DLC', () => {
    render(
      <ReceptionLine {...props} errors={{ lot: 'Lot obligatoire', dlc: 'DLC obligatoire' }} />,
    );
    expect(screen.getByText('Lot obligatoire')).toBeInTheDocument();
    expect(screen.getByLabelText('DLC / DDM')).toHaveAttribute('aria-invalid', 'true');
  });
  it.each([
    ['gtin', 'Nouveau fournisseur'],
    ['off', 'Open Food Facts'],
    ['new', 'À créer'],
  ] as const)('match %s', (match, text) => {
    render(<ReceptionLine {...props} match={match} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
  it('confirms the line', async () => {
    const onConfirm = vi.fn();
    render(<ReceptionLine {...props} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer la ligne' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
