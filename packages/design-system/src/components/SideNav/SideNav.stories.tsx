import type { Meta, StoryObj } from '@storybook/react';
import { SideNav } from './SideNav';

const meta = {
  title: 'Navigation/SideNav',
  component: SideNav,
  tags: ['autodocs'],
} satisfies Meta<typeof SideNav>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { badges: { print: 12, prices: 3 } } };
export const CustomItems: Story = {
  args: {
    active: 'a',
    items: [
      { id: 'a', label: 'Caisse', icon: 'grid' },
      { id: 'b', label: 'Stock', icon: 'box' },
    ],
  },
};
export const Controlled: Story = { args: { active: 'stock' } };

/** The sections of the till as the app lists them, one state per active section. */
const sections = {
  badges: { orders: 4, prices: 7 },
  items: [
    { id: 'sale', label: 'Vente', icon: 'grid' as const },
    { id: 'orders', label: 'Commandes', icon: 'cart' as const },
    { id: 'returns', label: 'Retours', icon: 'return' as const },
    { id: 'closing', label: 'Clôture Z', icon: 'lock' as const },
    { id: 'reception', label: 'Réception', icon: 'truck' as const },
    { id: 'stock', label: 'Stock', icon: 'box' as const },
    { id: 'prices', label: 'Prix', icon: 'tag' as const },
    { id: 'labels', label: 'Étiquettes', icon: 'printer' as const },
    { id: 'register', label: 'Registre', icon: 'list' as const },
    { id: 'compliance', label: 'Conformité', icon: 'file-text' as const },
    { id: 'management', label: 'Gestion', icon: 'chart' as const },
    { id: 'settings', label: 'Réglages', icon: 'settings' as const },
  ],
};
export const TillSale: Story = { args: { ...sections, active: 'sale' } };
export const TillOrders: Story = { args: { ...sections, active: 'orders' } };
export const TillReturns: Story = { args: { ...sections, active: 'returns' } };
export const TillClosing: Story = { args: { ...sections, active: 'closing' } };
export const TillReception: Story = { args: { ...sections, active: 'reception' } };
export const TillStock: Story = { args: { ...sections, active: 'stock' } };
export const TillPrices: Story = { args: { ...sections, active: 'prices' } };
export const TillLabels: Story = { args: { ...sections, active: 'labels' } };
export const TillRegister: Story = { args: { ...sections, active: 'register' } };
export const TillCompliance: Story = { args: { ...sections, active: 'compliance' } };
export const TillManagement: Story = { args: { ...sections, active: 'management' } };
export const TillSettings: Story = { args: { ...sections, active: 'settings' } };
/** A phone used for receiving opens this section only. */
export const PhoneReception: Story = {
  args: { active: 'reception', items: [sections.items[4]!] },
};
