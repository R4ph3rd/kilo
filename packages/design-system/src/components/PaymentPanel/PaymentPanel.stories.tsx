import type { Meta, StoryObj } from '@storybook/react';
import { PaymentPanel } from './PaymentPanel';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Checkout/PaymentPanel',
  component: PaymentPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof PaymentPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CashChange: Story = { args: { total: 19_270_000, defaultReceived: '20' } };
export const CashShort: Story = { args: { total: 19_270_000, defaultReceived: '10' } };
export const Card: Story = { args: { total: 19_270_000, defaultMethod: 'card' } };
export const Cheque: Story = { args: { total: 19_270_000, defaultMethod: 'cheque' } };
export const CardAndChequeOnly: Story = {
  args: { total: 19_270_000, methods: ['card', 'cheque'] },
};

export const TillDue: Story = { parameters: desk(400), args: { total: 16_970_000 } };
