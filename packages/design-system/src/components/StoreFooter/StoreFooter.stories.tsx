import type { Meta, StoryObj } from '@storybook/react';
import { StoreFooter } from './StoreFooter';

const meta = {
  title: 'Storefront/StoreFooter',
  component: StoreFooter,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    name: 'Vrac et Primeur',
    address: ['12 rue des Halles', '75001 Paris'],
    hours: [
      { days: 'Lundi au samedi', hours: '8 h 30 - 19 h 30' },
      { days: 'Dimanche', hours: '9 h - 13 h' },
    ],
    pickupInfo: 'Retirez votre commande en magasin, à la caisse, avec votre nom.',
    links: <a href="#/mentions">Mentions légales</a>,
  },
} satisfies Meta<typeof StoreFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithoutPickup: Story = { args: { pickupInfo: undefined } };
