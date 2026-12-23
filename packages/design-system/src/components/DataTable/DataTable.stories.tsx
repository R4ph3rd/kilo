import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Stack } from '../Stack/Stack';
import { TextField } from '../TextField/TextField';
import { DlcBadge } from '../DlcBadge/DlcBadge';
import { eur, eurPrecise } from '../eur/eur';
import { DataTable, type DataTableRow, type DataTableSort } from './DataTable';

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

const cols = [
  { key: 'p', label: 'Produit' },
  { key: 'l', label: 'Lot' },
  { key: 'q', label: 'Restant', num: true },
];
const data = [
  { p: 'Yaourt fermier bio', l: 'Y-1204', q: '14 pots' },
  { p: 'Lentilles vertes', l: 'L2411-07', q: '17,8 kg' },
  { p: 'Noix de cajou', l: 'N-0099', q: '3,2 kg' },
];

/** Default: columns take their content width plus the column gap and hug the left. */
export const Compact: Story = { name: 'Compact (défaut)', args: { columns: cols, rows: data } };
/** `layout="fill"` opts back into full width. */
export const Fill: Story = { args: { columns: cols, rows: data, layout: 'fill' } };

function SortableDemo() {
  const [sort, setSort] = useState<DataTableSort | null>(null);
  const rows = sort
    ? [...data].sort(
        (a, b) =>
          String(a[sort.key as 'p']).localeCompare(String(b[sort.key as 'p']), 'fr') *
          (sort.dir === 'asc' ? 1 : -1),
      )
    : data;
  return (
    <DataTable
      columns={cols.map((c) => ({ ...c, sortable: true }))}
      rows={rows}
      sort={sort}
      onSortChange={setSort}
    />
  );
}

export const Sortable: Story = {
  args: { columns: cols, rows: data },
  render: () => <SortableDemo />,
};

export const Grouped: Story = {
  args: {
    columns: [
      { key: 'd', label: 'Arrivée' },
      { key: 'p', label: 'Produit' },
      { key: 'q', label: 'Quantité', num: true },
    ],
    rows: [
      { d: '19/11/26', p: 'Lentilles vertes', q: '25 kg' },
      { d: '19/11/26', p: 'Riz basmati', q: '10 kg' },
      { d: '18/11/26', p: 'Yaourt fermier', q: '24 pots' },
      { d: '18/11/26', p: 'Noix de cajou', q: '5 kg' },
      { d: '17/11/26', p: 'Quinoa', q: '8 kg' },
    ],
    groupBy: (r) => String(r.d),
    onRow: () => undefined,
  },
};

function ReorderableDemo() {
  const [items, setItems] = useState(['Vrac 5 %', 'Fin de DLC 30 %', 'Fidélité 10 %']);
  const rows: DataTableRow[] = items.map((n) => ({ n, v: '5 %' }));
  return (
    <DataTable
      columns={[
        { key: 'n', label: 'Remise' },
        { key: 'v', label: 'Valeur', num: true },
      ]}
      rows={rows}
      reorderable
      handleLabel={(r) => `Déplacer la remise ${String(r.n)}`}
      reorderAnnounce={(e) =>
        ({
          grab: `${String(e.row.n)} saisie, position ${e.from + 1}`,
          move: `Position ${e.to + 1}`,
          drop: `${String(e.row.n)} déposée en position ${e.to + 1}`,
          cancel: 'Déplacement annulé',
        })[e.type]
      }
      onReorder={(from, to) =>
        setItems((l) => {
          const n = [...l];
          n.splice(to, 0, n.splice(from, 1)[0]!);
          return n;
        })
      }
    />
  );
}

export const Reorderable: Story = {
  args: { columns: cols, rows: data },
  render: () => <ReorderableDemo />,
};

/** Inline edit: the caller renders inputs in cells and swaps Modifier for Valider. */
function InlineEditDemo() {
  const [editing, setEditing] = useState<number | null>(1);
  const names = ['Vrac 5 %', 'Fin de DLC 30 %', 'Fidélité 10 %'];
  const rows: DataTableRow[] = names.map((n, i) => ({
    n: editing === i ? <TextField label="Nom" defaultValue={n} /> : n,
    a: (
      <div className="kl-row">
        <Button
          size="sm"
          variant={editing === i ? 'pay' : 'secondary'}
          onClick={() => setEditing(editing === i ? null : i)}
        >
          {editing === i ? 'Valider' : 'Modifier'}
        </Button>
        <Button size="sm" variant="danger-outline">
          Supprimer
        </Button>
      </div>
    ),
  }));
  return (
    <DataTable
      columns={[
        { key: 'n', label: 'Remise' },
        { key: 'a', label: 'Actions' },
      ]}
      rows={rows}
      rowEditing={(_, i) => i === editing}
    />
  );
}

export const InlineEdit: Story = {
  args: { columns: cols, rows: data },
  render: () => <InlineEditDemo />,
};

/** `wrap` on the long text column: at a narrow width it wraps at word boundaries, numbers and amounts stay whole. */
export const WrapColumn: Story = {
  args: { columns: cols, rows: data },
  render: () => (
    <Stack maxWidth="size-form-w">
      <DataTable
        columns={[
          { key: 'name', label: 'Produit', wrap: true },
          { key: 'lot', label: 'Lot' },
          { key: 'qty', label: 'Quantité', num: true },
        ]}
        rows={[
          {
            name: 'Barquette de fruits (etiquette prix) pour la vente à emporter',
            lot: 'L-2041',
            qty: '12,500 kg',
          },
          { name: 'Lentilles vertes', lot: 'L-2042', qty: '3,250 kg' },
        ]}
      />
    </Stack>
  ),
};
