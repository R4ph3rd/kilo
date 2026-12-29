import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReceptionLineCard } from './ReceptionLineCard';

const full = {
  product: 'Lentilles vertes',
  packaging: 'Sac de 10 kg · Biovrac Ouest',
  packs: 2,
  quantity: '20 kg',
  lot: 'L2411-07',
  dlc: '30/11/2027',
  origin: 'France',
  priceMicros: 38_000_000,
  bin: 'BAC-04',
};

describe('ReceptionLineCard', () => {
  it('shows every field of the line, price through eurPrecise', () => {
    render(<ReceptionLineCard {...full} />);
    for (const t of [
      'Lentilles vertes',
      '20 kg',
      'L2411-07',
      'DLC',
      '30/11/2027',
      'France',
      'BAC-04',
    ])
      expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText(/38,00/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('says when lot, date and price are missing, and hides optional rows', () => {
    render(<ReceptionLineCard product="Yaourt" packs={1} dlcKind="DDM" />);
    expect(screen.getAllByText('Non renseigné')).toHaveLength(3);
    expect(screen.getByText('DDM')).toBeInTheDocument();
    expect(screen.queryByText('Origine')).toBeNull();
    expect(screen.queryByText('Quantité')).toBeNull();
  });
  it('lists errors and edits by an action named after the product', async () => {
    const onEdit = vi.fn();
    render(<ReceptionLineCard {...full} errors={['Lot obligatoire']} onEdit={onEdit} />);
    expect(screen.getByRole('listitem')).toHaveTextContent('Lot obligatoire');
    await userEvent.click(screen.getByRole('button', { name: 'Modifier : Lentilles vertes' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
  it('disabled blocks the edit action; labels override', () => {
    render(<ReceptionLineCard {...full} onEdit={() => {}} disabled labels={{ edit: 'Edit' }} />);
    expect(screen.getByRole('button', { name: 'Edit : Lentilles vertes' })).toBeDisabled();
  });
  it('shows the note', () => {
    render(<ReceptionLineCard {...full} note="Prix de la dernière réception" />);
    expect(screen.getByText('Prix de la dernière réception')).toBeInTheDocument();
  });
  it('removes by its own action named after the product, without editing', async () => {
    const onEdit = vi.fn();
    const onRemove = vi.fn();
    render(<ReceptionLineCard {...full} onEdit={onEdit} onRemove={onRemove} />);
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer : Lentilles vertes' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });
  it('offers removal without edit, and disabled blocks it', () => {
    render(<ReceptionLineCard {...full} onRemove={() => {}} disabled />);
    expect(screen.getByRole('button', { name: 'Supprimer : Lentilles vertes' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Modifier/ })).toBeNull();
  });
});
