import type { Meta, StoryObj } from '@storybook/react';
import { useState, type ComponentProps } from 'react';
import { Button } from '../Button/Button';
import { TicketPanel } from './TicketPanel';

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
export const WithLineSelection: Story = {
  args: { number: '0152' },
  render: (args) => <SelectionDemo {...args} />,
};

function SelectionDemo(args: ComponentProps<typeof TicketPanel>) {
  const [sel, setSel] = useState<string | undefined>('l2');
  const actions = (
    <>
      <Button variant="secondary" icon="percent">
        Remise ligne
      </Button>
      <Button variant="secondary" icon="trash">
        Annuler la ligne
      </Button>
    </>
  );
  return (
    <TicketPanel
      {...args}
      selectedLineId={sel}
      onSelectLine={(id) => setSel((cur) => (cur === id ? undefined : id))}
      lines={[
        {
          id: 'l1',
          name: 'Lentilles vertes',
          detail: '0,742 kg × 6,30 €/kg',
          total: 4_670_000,
          actions,
        },
        {
          id: 'l2',
          name: 'Tomates cœur de bœuf',
          detail: '1,215 kg × 3,95 €/kg',
          total: 4_800_000,
          actions,
        },
        { id: 'l3', name: 'Savon d’Alep', detail: '2 × 4,90 €', total: 9_800_000, actions },
      ]}
    />
  );
}
