import type { Meta, StoryObj } from '@storybook/react';
import { ReceptionLine } from './ReceptionLine';

const at = (width: number) => ({
  viewport: {
    viewports: {
      phone: { name: `Phone ${width}`, styles: { width: `${width}px`, height: '740px' } },
    },
    defaultViewport: 'phone',
  },
});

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
export const Controlled: Story = {
  args: {
    product: 'Lentilles vertes',
    packaging: 'Sac de 10 kg · Biovrac Ouest',
    values: {
      packs: 2,
      lot: 'L2411-07',
      dlc: '30/11/2027',
      dlcKind: 'DDM',
      origin: 'France',
      price: '38,00',
    },
    onChange: () => {},
    onCancel: () => {},
    confirmLabel: 'Enregistrer',
  },
};
export const AllFieldErrors: Story = {
  args: {
    product: 'Yaourt fermier',
    packaging: 'Carton de 12 pots',
    errors: {
      packs: 'Au moins 1 colis',
      lot: 'Obligatoire pour un produit emballé',
      dlc: 'Format JJ/MM/AAAA',
      origin: 'Origine à préciser',
      price: 'Prix invalide',
    },
  },
};
export const Disabled: Story = {
  args: { ...Prefilled.args, disabled: true },
};
export const ToEnterWeight: Story = {
  parameters: at(390),
  args: {
    product: 'Pommes Gala',
    packaging: 'Cagette · Vergers du Lac',
    quantityKind: 'weight',
    price: '18,00',
    missing: ['quantity', 'lot', 'origin'],
  },
};
export const ToEnterPieces: Story = {
  parameters: at(390),
  args: {
    product: 'Yaourt fermier',
    packaging: 'Carton',
    quantityKind: 'pieces',
    missing: ['quantity', 'dlc', 'price'],
  },
};
