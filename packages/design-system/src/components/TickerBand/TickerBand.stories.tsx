import type { Meta, StoryObj } from '@storybook/react';
import { TickerBand } from './TickerBand';

const meta = {
  title: 'Storefront/TickerBand',
  component: TickerBand,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof TickerBand>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { items: ['Vrac', 'Local', 'De saison'] } };
