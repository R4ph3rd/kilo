import type { Meta, StoryObj } from '@storybook/react';
import { useState, type ComponentProps } from 'react';
import { TicketPanel } from './TicketPanel';
import { desk } from '../../storefront/screenStates';

const meta = {
  title: 'Checkout/TicketPanel',
  component: TicketPanel,
  tags: ['autodocs'],
} satisfies Meta<typeof TicketPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const WithLines: Story = {
  args: {
    number: '0148',
    lines: [
      { id: 'l1', name: 'Lentilles vertes', detail: '0,742 kg × 6,30 €/kg', total: 4_670_000 },
      { id: 'l2', name: 'Tomates cœur de bœuf', detail: '1,215 kg × 3,95 €/kg', total: 4_800_000 },
      { id: 'l3', name: 'Savon d’Alep', detail: '2 × 4,90 €', total: 9_800_000 },
    ],
  },
};
export const WithDiscount: Story = {
  args: { ...WithLines.args, number: '0149', discount: 1_500_000 },
};
export const Empty: Story = { args: { number: '0150' } };
export const WithTicketNumber: Story = {
  args: { ...WithLines.args, number: '0151', ticketNumber: '2026-000123' },
};
export const WithCancelledAndBulkLines: Story = {
  args: {
    number: '0152',
    lines: [
      {
        id: 'l1',
        name: 'Lentilles vertes',
        detail: '0,742 kg × 6,30 €/kg',
        total: 4_170_000,
        discount: 500_000,
        tare: '0,412',
        net: '0,742',
        origin: 'France',
      },
      { id: 'l2', name: 'Œufs x6', detail: '1 × 3,20 €', total: 3_200_000, voided: true },
      { id: 'l3', name: 'Savon d’Alep', detail: '2 × 4,90 €', total: 9_800_000 },
    ],
  },
};
const names = [
  'Lentilles vertes',
  'Tomates cœur de bœuf',
  'Savon d’Alep',
  'Abricots',
  'Riz basmati',
  'Œufs x6',
];
const longLines = Array.from({ length: 30 }, (_, i) => ({
  id: `l${i}`,
  name: `${names[i % names.length]}`,
  compact: true,
  quantity: i % 2 ? '×2' : '0,742 kg',
  total: 1_000_000 + i * 150_000,
}));

function Swipe(args: ComponentProps<typeof TicketPanel>) {
  const [lines, setLines] = useState(args.lines ?? []);
  return (
    <TicketPanel
      {...args}
      lines={lines}
      onRemove={(_, id) => setLines((ls) => ls.filter((l) => l.id !== id))}
      onDiscountLine={() => {}}
    />
  );
}
/** Swipe a line to the left (touch or mouse): Remise and Supprimer pop out as round bubbles. */
export const TicketSwipe: Story = {
  name: 'POS/Ticket swipe',
  args: { ...WithLines.args, number: '0153' },
  render: (args) => <Swipe {...args} />,
};
const frame = (w: number, h: number) => ({
  height: `${h}px`,
  width: `${w}px`,
  display: 'flex',
  justifyContent: 'flex-end',
});
/** 30 lines at 1280 x 800: the lines scroll, the total and the actions stay visible. */
export const LongTicket1280x800: Story = {
  args: { number: '0154', lines: longLines },
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <div style={frame(1280, 800)}>
      <Swipe {...args} />
    </div>
  ),
};
/** Same at the tablet size 1024 x 768. */
export const LongTicket1024x768: Story = {
  args: { number: '0155', lines: longLines },
  parameters: { layout: 'fullscreen' },
  render: (args) => (
    <div style={frame(1024, 768)}>
      <Swipe {...args} />
    </div>
  ),
};

/** The ticket column of the till. */
const piece = {
  id: 'p',
  compact: true,
  name: 'Lentilles vertes 500 g',
  quantity: '×2',
  total: 5_000_000,
};
const weighed = {
  id: 'w',
  compact: true,
  name: 'Pommes Gala',
  quantity: '1,240 kg',
  total: 3_970_000,
};
const honey = {
  id: 'h',
  compact: true,
  name: 'Miel de fleurs 500 g',
  quantity: '×1',
  total: 8_000_000,
};
const actions = {
  number: '11',
  onRemove: () => {},
  onDiscountLine: () => {},
  onHold: () => {},
  onDiscount: () => {},
  onPay: () => {},
};
export const TillOneLine: Story = { parameters: desk(400), args: { ...actions, lines: [piece] } };
export const TillTwoLines: Story = {
  parameters: desk(400),
  args: { ...actions, lines: [piece, weighed] },
};
export const TillThreeLines: Story = {
  parameters: desk(400),
  args: { ...actions, lines: [piece, weighed, honey] },
};
export const TillCancelledLine: Story = {
  parameters: desk(400),
  args: { ...actions, lines: [{ ...piece, voided: true }] },
};
