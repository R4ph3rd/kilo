import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReceptionLine, type ReceptionLineValues } from './ReceptionLine';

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
  it('uncontrolled: edits stay in the component and confirm passes the values', async () => {
    const onConfirm = vi.fn();
    render(<ReceptionLine {...props} lot="A" onConfirm={onConfirm} />);
    await userEvent.type(screen.getByLabelText('N° de lot'), 'B');
    await userEvent.click(screen.getByRole('button', { name: 'DDM' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer la ligne' }));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ lot: 'AB', dlcKind: 'DDM', packs: 1 }),
    );
  });
  const initial: ReceptionLineValues = {
    packs: 2,
    lot: 'L1',
    dlc: '01/01/2028',
    dlcKind: 'DDM',
    origin: 'France',
    price: '10,00',
  };
  it('controlled: shows the values and ignores local edits until the parent updates', async () => {
    const onChange = vi.fn();
    render(<ReceptionLine {...props} values={initial} onChange={onChange} />);
    expect(screen.getByLabelText('N° de lot')).toHaveValue('L1');
    expect(screen.getByRole('button', { name: 'DDM' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.type(screen.getByLabelText('N° de lot'), 'X');
    expect(onChange).toHaveBeenLastCalledWith({ ...initial, lot: 'L1X' });
    expect(screen.getByLabelText('N° de lot')).toHaveValue('L1');
  });
  it('controlled with a stateful parent, confirm and cancel', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    function Host() {
      const [v, setV] = useState(initial);
      return (
        <ReceptionLine
          {...props}
          values={v}
          onChange={setV}
          onConfirm={onConfirm}
          onCancel={onCancel}
          confirmLabel="Enregistrer"
        />
      );
    }
    render(<Host />);
    await userEvent.type(screen.getByLabelText('Origine'), 'e');
    await userEvent.click(screen.getByRole('button', { name: 'Augmenter' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({ origin: 'Francee', packs: 3 }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
  it('shows errors on every field', () => {
    render(
      <ReceptionLine
        {...props}
        errors={{ packs: 'e1', lot: 'e2', dlc: 'e3', origin: 'e4', price: 'e5' }}
      />,
    );
    for (const e of ['e1', 'e2', 'e3', 'e4', 'e5']) expect(screen.getByText(e)).toBeInTheDocument();
  });
  it('disabled blocks every control', () => {
    render(<ReceptionLine {...props} disabled onCancel={() => {}} />);
    expect(screen.getByLabelText('N° de lot')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Confirmer la ligne' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeDisabled();
  });
  it('labels override the French defaults', () => {
    render(<ReceptionLine {...props} match="edit" labels={{ lot: 'Lot no', matchEdit: 'Edit' }} />);
    expect(screen.getByLabelText('Lot no')).toBeInTheDocument();
    expect(screen.getByText('Edit')).toBeInTheDocument();
  });
  it('takes the price suffix from labels and defaults to the euro sign', () => {
    const { unmount } = render(<ReceptionLine {...props} />);
    expect(screen.getByText('€')).toBeInTheDocument();
    unmount();
    render(<ReceptionLine {...props} labels={{ priceSuffix: 'EUR' }} />);
    expect(screen.getByText('EUR')).toBeInTheDocument();
    expect(screen.queryByText('€')).toBeNull();
  });

  it('has no quantity field and no mark without the new props', () => {
    render(<ReceptionLine {...props} />);
    expect(screen.queryByLabelText('Poids par colis')).toBeNull();
    expect(screen.queryByLabelText('Pièces par colis')).toBeNull();
    expect(screen.queryByText('À saisir')).toBeNull();
    expect(document.body).toHaveFocus();
  });
  it.each([
    ['12,5', 12500],
    ['0,005', 5],
    ['1.234', 1234],
    ['25', 25000],
  ])('weight %s kg is reported as %i grams', async (text, grams) => {
    const onConfirm = vi.fn();
    render(<ReceptionLine {...props} quantityKind="weight" onConfirm={onConfirm} />);
    await userEvent.type(screen.getByLabelText('Poids par colis'), text);
    expect(screen.getByLabelText('Poids par colis')).toHaveValue(text);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer la ligne' }));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ quantity: grams }));
  });
  it('refuses characters that are not a quantity; empty or zero is undefined', async () => {
    const onChange = vi.fn();
    render(<ReceptionLine {...props} quantityKind="pieces" onChange={onChange} />);
    const field = screen.getByLabelText('Pièces par colis');
    await userEvent.type(field, 'a1,2');
    expect(field).toHaveValue('12');
    await userEvent.clear(field);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ quantity: undefined }));
    await userEvent.type(field, '0');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ quantity: undefined }));
  });
  it('controlled quantity follows the parent values', () => {
    const { rerender } = render(
      <ReceptionLine {...props} quantityKind="weight" values={{ ...initial, quantity: 10000 }} />,
    );
    expect(screen.getByLabelText('Poids par colis')).toHaveValue('10');
    rerender(
      <ReceptionLine {...props} quantityKind="weight" values={{ ...initial, quantity: 2050 }} />,
    );
    expect(screen.getByLabelText('Poids par colis')).toHaveValue('2,05');
  });
  it('marks missing fields with text and focuses the first one in screen order', () => {
    render(
      <ReceptionLine {...props} quantityKind="weight" missing={['origin', 'quantity', 'lot']} />,
    );
    expect(screen.getAllByText('À saisir')).toHaveLength(3);
    expect(screen.getByLabelText('Poids par colis')).toHaveFocus();
    expect(screen.getByLabelText('Origine')).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText('Origine')).toHaveAccessibleDescription('À saisir');
    expect(screen.getByLabelText('DLC / DDM')).not.toHaveAttribute('data-missing');
  });
  it.each([
    ['lot', 'N° de lot'],
    ['dlc', 'DLC / DDM'],
    ['origin', 'Origine'],
    ['price', 'Prix du colis HT'],
  ] as const)('focuses a missing %s', (field, label) => {
    render(<ReceptionLine {...props} missing={[field]} />);
    expect(screen.getByLabelText(label)).toHaveFocus();
  });
  it('drops the mark once filled without stealing the focus', async () => {
    render(<ReceptionLine {...props} missing={['lot', 'origin']} />);
    await userEvent.type(screen.getByLabelText('N° de lot'), 'L1');
    expect(screen.getAllByText('À saisir')).toHaveLength(1);
    expect(screen.getByLabelText('N° de lot')).toHaveFocus();
  });
  it('focuses again for another product, and an error replaces the mark', () => {
    const { rerender } = render(<ReceptionLine {...props} missing={['origin']} />);
    screen.getByLabelText('Origine').blur();
    rerender(<ReceptionLine {...props} missing={['origin']} />);
    expect(screen.getByLabelText('Origine')).not.toHaveFocus();
    rerender(<ReceptionLine {...props} product="Pommes" missing={['origin']} />);
    expect(screen.getByLabelText('Origine')).toHaveFocus();
    rerender(<ReceptionLine {...props} missing={['origin']} errors={{ origin: 'Obligatoire' }} />);
    expect(screen.getByText('Obligatoire')).toBeInTheDocument();
    expect(screen.queryByText('À saisir')).toBeNull();
  });
});
