import type { Meta, StoryObj } from '@storybook/react';
import { StoreFooter } from './StoreFooter';
import { desk, phone } from '../../storefront/screenStates';
import { Text } from '../Text/Text';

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

/** The footer of the store pages, with weekly hours, then with a single line of hours. */
const store = {
  name: 'Épicerie du Marché',
  address: ['12 rue des Halles', '69001 Lyon', 'Tél. 04 78 00 00 00'],
  hours: [
    { days: 'Lun', hours: 'Fermé' },
    { days: 'Mar-Sam', hours: '9h30-19h30' },
    { days: 'Dim', hours: '9h-13h' },
  ],
  pickupInfo: <Text>Produits en libre-service et à la pesée, venez avec vos contenants.</Text>,
  links: undefined,
};
const short = {
  name: 'Boutique Essai',
  address: ['1 place du Marché', '00000 Ville-Essai', 'Tél. 00 00 00 00 00'],
  hours: [{ days: 'Lun-Dim', hours: '7h-23h' }],
  pickupInfo: <Text>Présentez votre numéro de commande.</Text>,
  links: undefined,
};
export const StorePhone: Story = { parameters: phone(390), args: store };
export const StoreDesktop: Story = { parameters: desk(1440), args: store };
export const StoreOneHoursLinePhone: Story = { parameters: phone(390), args: short };
export const StoreOneHoursLineDesktop: Story = { parameters: desk(1440), args: short };
