import type { Meta, StoryObj } from '@storybook/react';
import { Numpad } from './Numpad';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Forms/Numpad',
  component: Numpad,
  tags: ['autodocs'],
} satisfies Meta<typeof Numpad>;
export default meta;
type Story = StoryObj<typeof meta>;

export const FreeAmount: Story = { args: { label: 'Montant libre', defaultValue: '4,50' } };
export const Weight: Story = { args: { label: 'Poids', unit: 'kg', decimals: 3 } };
export const MaskedPin: Story = {
  args: { label: 'Code PIN', mask: true, allowDecimal: false, maxLength: 6, defaultValue: '123' },
};
export const IntegerOnly: Story = { args: { label: 'Quantité', unit: 'u', allowDecimal: false } };

export const TillAmount: Story = { parameters: desk(360), args: { label: 'Montant libre' } };
export const TillPin: Story = {
  parameters: desk(360),
  args: { label: 'Code PIN', mask: true, allowDecimal: false, maxLength: 6 },
};
export const TillPinTyped: Story = {
  parameters: desk(360),
  args: { label: 'Code PIN', mask: true, allowDecimal: false, maxLength: 6, defaultValue: '1234' },
};
export const TillReceived: Story = { parameters: desk(350), args: { label: 'Reçu' } };

export const TillTypedAmount: Story = {
  parameters: desk(360),
  args: { label: 'Montant', defaultValue: '350' },
};
export const TillCashCounted: Story = {
  parameters: desk(360),
  args: { label: 'Espèces comptées' },
};
export const TillDiscountPercent: Story = {
  parameters: desk(360),
  args: { label: 'Remise en pourcentage', unit: '%' },
};
export const TillPinShort: Story = {
  parameters: desk(360),
  args: { label: 'Code PIN', mask: true, allowDecimal: false, maxLength: 6, defaultValue: '12' },
};
export const TillPinFull: Story = {
  parameters: desk(360),
  args: {
    label: 'Code PIN',
    mask: true,
    allowDecimal: false,
    maxLength: 6,
    defaultValue: '123456',
  },
};
