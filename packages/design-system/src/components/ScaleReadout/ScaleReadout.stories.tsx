import type { Meta, StoryObj } from '@storybook/react';
import { ScaleReadout } from './ScaleReadout';

const meta = {
  title: 'Checkout/ScaleReadout',
  component: ScaleReadout,
  tags: ['autodocs'],
} satisfies Meta<typeof ScaleReadout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TypedWeightDoubleClick: Story = {
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    pricePerKg: 6_300_000,
    total: 4_670_000,
    onWeightDoubleClick: () => undefined,
  },
};
export const Stable: Story = {
  args: { product: 'Lentilles vertes', weight: '0,742', pricePerKg: 6_300_000, total: 4_670_000 },
};
export const Settling: Story = {
  args: {
    product: 'Lentilles vertes',
    weight: '0,738',
    pricePerKg: 6_300_000,
    total: 4_650_000,
    stable: false,
  },
};
export const WithTare: Story = {
  args: {
    product: 'Lentilles vertes',
    weight: '0,742',
    tare: '0,412',
    pricePerKg: 6_300_000,
    total: 4_670_000,
  },
};
export const Disconnected: Story = {
  args: { product: 'Lentilles vertes', pricePerKg: 6_300_000, state: 'disconnected' },
};
export const FromGrams: Story = {
  args: {
    product: 'Lentilles vertes',
    grams: 742,
    tareGrams: 412,
    pricePerKg: 6_300_000,
    total: 4_670_000,
  },
};

export const NoAction: Story = {
  args: { product: 'Lentilles vertes', weight: '0,742', pricePerKg: 6_300_000, total: 4_670_000 },
};
export const ManualEntryButton: Story = {
  args: {
    product: 'Lentilles vertes',
    grams: 742,
    pricePerKg: 6_300_000,
    total: 4_675_000,
    onAdd: () => undefined,
    onManualEntry: () => undefined,
  },
};
