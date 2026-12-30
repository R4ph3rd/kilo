import type { Meta, StoryObj } from '@storybook/react';
import citron from '../../storefront/photos/citron.webp';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import salade from '../../storefront/photos/salade.webp';
import { PlateCluster } from './PlateCluster';

const meta = {
  title: 'Storefront/PlateCluster',
  component: PlateCluster,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof PlateCluster>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ThreePlates: Story = {
  args: {
    plates: [
      { src: pomme, alt: 'Pommes', category: 'fruits' },
      { src: citron, alt: 'Citrons', category: 'fruits' },
      { src: salade, alt: 'Salades', category: 'legumes' },
    ],
  },
};
export const OnePlateWithoutPhoto: Story = {
  args: { plates: [{ alt: 'Légumes', category: 'legumes' }] },
};
