import type { Meta, StoryObj } from '@storybook/react';
import { ReceptionLineCard } from './ReceptionLineCard';

const at = (width: number) => ({
  viewport: {
    viewports: {
      phone: { name: `Phone ${width}`, styles: { width: `${width}px`, height: '740px' } },
    },
    defaultViewport: 'phone',
  },
});

const meta = {
  title: 'Receiving/ReceptionLineCard',
  component: ReceptionLineCard,
  tags: ['autodocs'],
  parameters: at(390),
  args: {
    product: 'Lentilles vertes',
    packaging: 'Sac de 10 kg · Biovrac Ouest',
    packs: 2,
    quantity: '20 kg',
    lot: 'L2411-07',
    dlc: '30/11/2027',
    origin: 'France',
    priceMicros: 38_000_000,
    onEdit: () => {},
  },
} satisfies Meta<typeof ReceptionLineCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Complete: Story = {};
export const WithBin: Story = { args: { bin: 'BAC-04', dlcKind: 'DDM' } };
export const Incomplete: Story = {
  parameters: at(360),
  args: {
    product: 'Yaourt fermier au lait entier de la ferme des Trois Chênes',
    lot: undefined,
    dlc: undefined,
    errors: ['Lot obligatoire', 'DLC obligatoire'],
  },
};
export const RemovableWithNote: Story = {
  args: { note: 'Prix de la dernière réception', onRemove: () => {} },
};
