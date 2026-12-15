import type { Meta, StoryObj } from '@storybook/react';
import { DlcBadge } from '../DlcBadge/DlcBadge';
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
