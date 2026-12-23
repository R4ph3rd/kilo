import type { Meta, StoryObj } from '@storybook/react';
import { BinCard } from './BinCard';

const meta = {
  title: 'Receiving/BinCard',
  component: BinCard,
  tags: ['autodocs'],
} satisfies Meta<typeof BinCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Low: Story = {
  args: {
    code: 'BAC-014',
    product: 'Riz basmati',
    lot: 'L2410-22',
    dlc: '03/2028',
    filledAt: '12/12',
    remaining: 2.4,
    capacity: 15,
  },
};
export const Full: Story = { args: { ...Low.args, code: 'BAC-007', remaining: 13.5 } };
export const Pieces: Story = {
  args: {
    ...Full.args,
    code: 'BAC-021',
    product: 'Œufs vrac',
    remaining: 12,
    capacity: 40,
    unit: 'pièce',
  },
};
/** Three cards of different content in one grid row: name, lot lines, meter and action line up. */
export const AlignedRow: Story = {
  args: Low.args!,
  render: () => (
    <div
      style={{
        display: 'grid',
        gap: 'var(--space-4)',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
      }}
    >
      <BinCard
        code="BAC-014"
        product="Noix de cajou bio, origine Vietnam, grand calibre"
        lot="L2410-22"
        dlc="03/2028"
        filledAt="12/12"
        remaining={2.4}
        capacity={15}
      />
      <BinCard
        code="BAC-007"
        product="Riz"
        lot="L2411-03"
        dlc="09/2027"
        filledAt="01/12"
        remaining={13.5}
        capacity={15}
      />
      <BinCard code="BAC-020" empty />
    </div>
  ),
};
export const Empty: Story = { args: { code: 'BAC-020', empty: true } };
