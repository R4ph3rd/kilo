import type { Meta, StoryObj } from '@storybook/react';
import { DataTable } from '../DataTable/DataTable';
import { Numpad } from '../Numpad/Numpad';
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

/** Two-column form pattern (day close, counts): values on the left, `Numpad` on the right. Two equal columns of `Grid`; the left column is a compact table, not stretched. */
export const ValuesAndNumpad: Story = {
  render: () => (
    <Grid columns={2} gap={8}>
      <DataTable
        caption="Comptage des espèces"
        columns={[
          { key: 'k', label: 'Mode', fit: true },
          { key: 'v', label: 'Compté', num: true },
        ]}
        rows={[
          { k: 'Espèces', v: '124,50 €' },
          { k: 'Cartes', v: '842,10 €' },
        ]}
      />
      <Numpad label="Espèces comptées" />
    </Grid>
  ),
};
