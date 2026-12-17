import type { Meta, StoryObj } from '@storybook/react';
import { DlcBadge } from '../DlcBadge/DlcBadge';
import { eur, eurPrecise } from '../eur/eur';
import { DataTable } from './DataTable';

const meta = {
  title: 'Stock and traceability/DataTable',
  component: DataTable,
  tags: ['autodocs'],
} satisfies Meta<typeof DataTable>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Lots: Story = {
  args: {
    caption: 'Lots en stock',
    columns: [
      { key: 'p', label: 'Produit' },
      { key: 'l', label: 'Lot' },
      { key: 'd', label: 'DLC / DDM' },
      { key: 'q', label: 'Restant', num: true },
    ],
    rows: [
      { p: 'Yaourt fermier', l: 'Y-1204', d: <DlcBadge days={2} date="17/12" />, q: '14 pots' },
      {
        p: 'Lentilles vertes',
        l: 'L2411-07',
        d: <DlcBadge days={350} date="30/11/27" />,
        q: '17,8 kg',
      },
      { p: 'Clémentines', l: 'INT-1214-MDE', d: <DlcBadge days={6} date="21/12" />, q: '9,2 kg' },
    ],
  },
};

/** Money cell recipe: `eur()` for amounts, `eurPrecise()` for unit costs and prices below the cent. */
export const MoneyCells: Story = {
  args: {
    caption: 'Prix de revient',
    columns: [
      { key: 'p', label: 'Produit' },
      { key: 'cost', label: 'Coût au kg', num: true },
      { key: 'price', label: 'Prix de vente', num: true },
    ],
    rows: [
      { p: 'Lentilles vertes', cost: eurPrecise(3_456_700), price: eur(6_300_000) },
      { p: 'Riz basmati', cost: eurPrecise(2_500_000), price: eur(4_000_000) },
    ],
  },
};

/** With `onRow`, rows take focus (Tab), Enter and Space open them; `rowLabel` names each row. */
export const KeyboardRows: Story = {
  args: {
    caption: 'Lots en stock',
    columns: [
      { key: 'p', label: 'Produit' },
      { key: 'q', label: 'Restant', num: true },
    ],
    rows: [
      { p: 'Yaourt fermier', q: '14 pots' },
      { p: 'Lentilles vertes', q: '17,8 kg' },
    ],
    onRow: () => undefined,
    rowLabel: (r) => `Ouvrir ${String(r.p)}`,
  },
};
/** Manual price list: product and price side by side (`fit`), whole row is the hover and click area. */
export const PriceList: Story = {
  args: {
    columns: [
      { key: 'name', label: 'Produit', fit: true },
      { key: 'price', label: 'Prix' },
    ],
    rows: [
      { name: 'Lentilles vertes', price: '6,30 €/kg' },
      { name: 'Riz basmati', price: '4,80 €/kg' },
      { name: 'Noix de cajou', price: 'aucun' },
    ],
    onRow: () => undefined,
    rowLabel: (r) => `Modifier le prix de ${String(r.name)}`,
  },
};
