import type { Meta, StoryObj } from '@storybook/react';
import { desktop, mobile, summaryLines } from '../../storefront/orderFixtures';
import { OrderSummary } from './OrderSummary';

const meta = {
  title: 'Orders/OrderSummary',
  component: OrderSummary,
  args: { lines: summaryLines, total: 12_450_000, slot: 'mardi 29/12 à 10:30' },
} satisfies Meta<typeof OrderSummary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = { parameters: desktop };
export const Mobile: Story = { parameters: mobile };
export const Exact: Story = {
  args: { lines: summaryLines.slice(2), total: 7_800_000, slot: undefined },
};
