import type { Meta, StoryObj } from '@storybook/react';
import { TickerBand } from './TickerBand';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/TickerBand',
  component: TickerBand,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof TickerBand>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { items: ['Vrac', 'Local', 'De saison'] } };

export const HomePhone: Story = { parameters: phone(390), args: Default.args };
export const HomeDesktop: Story = { parameters: desk(1440), args: Default.args };
