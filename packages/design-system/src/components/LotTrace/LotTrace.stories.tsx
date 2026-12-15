import type { Meta, StoryObj } from '@storybook/react';
import { LotTrace } from './LotTrace';

const meta = {
  title: 'Stock and traceability/LotTrace',
  component: LotTrace,
  tags: ['autodocs'],
} satisfies Meta<typeof LotTrace>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    lot: 'L2411-07',
    product: 'Lentilles vertes',
    supplier: 'Biovrac Ouest',
    received: '02/12',
    events: [
      { type: 'reception', label: 'Réception bon BL-5521', when: '02/12 · 08:40', qty: '+20 kg' },
      { type: 'fill', label: 'Remplissage BAC-007', when: '02/12 · 09:05', qty: '10 kg' },
      { type: 'sale', label: 'Ticket 0097', when: '03/12 · 11:12', qty: '−0,742 kg' },
      { type: 'loss', label: 'Perte (sac percé)', when: '05/12 · 18:30', qty: '−0,300 kg' },
    ],
  },
};
