import type { Meta, StoryObj } from '@storybook/react';
import { TicketLine } from './TicketLine';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Checkout/TicketLine',
  component: TicketLine,
  tags: ['autodocs'],
} satisfies Meta<typeof TicketLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {
  args: { name: 'Lentilles vertes', detail: '0,742 kg × 6,30 €/kg', total: 4_670_000 },
};
export const WithQuantity: Story = {
  args: { name: 'Pommes Gala', detail: '2,10 € / pièce', total: 6_300_000, quantity: '×3' },
};
export const WeightWithQuantity: Story = {
  args: { name: 'Lentilles vertes', detail: '6,30 €/kg', total: 4_670_000, quantity: '0,742 kg' },
};
export const Voided: Story = {
  args: { name: 'Œufs x6', detail: '1 × 3,20 €', total: 3_200_000, voided: true },
};
export const WithDiscount: Story = {
  args: { name: 'Riz basmati', detail: '1 × 4,00 €', total: 3_500_000, discount: 500_000 },
};
export const BulkWithTareAndOrigin: Story = {
  args: {
    name: 'Lentilles vertes',
    detail: '0,742 kg × 6,30 €/kg',
    total: 4_670_000,
    tare: '0,412',
    net: '0,742',
    origin: 'France',
  },
};
export const NameOnly: Story = {
  args: {
    compact: true,
    name: 'Abricots',
    detail: '3,000 kg × 12,00 €/kg',
    tare: '0,000',
    net: '3,000',
    origin: 'Italie',
    quantity: '3,000 kg',
    total: 36_000_000,
  },
};
export const SwipeActions: Story = {
  args: { ...Active.args, actions: { onDiscount: () => {}, onRemove: () => {} } },
  parameters: {
    docs: { description: { story: 'Drag the line to the left, or focus it and press ArrowLeft.' } },
  },
};
export const SwipeOpen: Story = { args: { ...SwipeActions.args, open: true } };
export const WithStockCheckMarker: Story = {
  args: { ...Active.args, marker: 'Contrôle de stock' },
};

/** Lines of the till ticket (400 px): name only, quantity first, swipeable. */
const row = {
  compact: true,
  name: 'Lentilles vertes 500 g',
  quantity: '×1',
  total: 2_500_000,
  actions: { onDiscount: () => {}, onRemove: () => {} },
};
export const TillPiece: Story = { parameters: desk(398), args: row };
export const TillWeighed: Story = {
  parameters: desk(398),
  args: { ...row, name: 'Pommes Gala', quantity: '1,240 kg', total: 3_970_000 },
};
export const TillVoided: Story = {
  parameters: desk(398),
  args: { ...row, actions: undefined, voided: true },
};
