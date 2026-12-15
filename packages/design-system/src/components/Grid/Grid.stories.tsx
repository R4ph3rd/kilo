import type { Meta, StoryObj } from '@storybook/react';
import { StatCard } from '../StatCard/StatCard';
import { Grid } from './Grid';

const meta = {
  title: 'Layout/Grid',
  component: Grid,
  tags: ['autodocs'],
} satisfies Meta<typeof Grid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ThreeColumns: Story = {
  render: (args) => (
    <Grid {...args}>
      <StatCard label="Ventes du jour" value="1 451 €" tone="leaf" />
      <StatCard label="Étiquettes" value="12" tone="blush" />
      <StatCard label="Lots à J-3" value="4" />
    </Grid>
  ),
  args: { columns: 3, gap: 4 },
};
