import type { Meta, StoryObj } from '@storybook/react';
import { ReceptionLine } from './ReceptionLine';

const meta = {
  title: 'Receiving/ReceptionLine',
  component: ReceptionLine,
  tags: ['autodocs'],
} satisfies Meta<typeof ReceptionLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Prefilled: Story = {
  args: {
    product: 'Lentilles vertes',
    packaging: 'Sac de 10 kg · Biovrac Ouest',
    packs: 2,
    lot: 'L2411-07',
    dlc: '30/11/2027',
    origin: 'France',
    price: '38,00',
    prefilled: ['lot', 'dlc'],
  },
};
export const MissingLotAndDlc: Story = {
  args: {
    product: 'Yaourt fermier',
    packaging: 'Carton de 12 pots',
    match: 'new',
    errors: {
      lot: 'Obligatoire pour un produit emballé',
      dlc: 'Obligatoire pour un produit emballé',
    },
  },
};
