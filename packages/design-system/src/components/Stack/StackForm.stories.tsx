import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Grid } from '../Grid/Grid';
import { Select } from '../Select/Select';
import { TextField } from '../TextField/TextField';
import { Stack } from './Stack';

const meta = {
  title: 'Layout/Two-column form',
  component: Stack,
} satisfies Meta<typeof Stack>;
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Two-column form pattern (R-F7): `Stack maxWidth="size-form-w"` caps the form, a `Grid min="size-field-w"`
 * puts two fields side by side and falls back to one column when the container is narrower than two fields.
 */
export const TwoColumnForm: Story = {
  render: () => (
    <Stack gap={4} maxWidth="size-form-w">
      <Grid min="size-field-w" gap={4}>
        <TextField label="Numéro de lot" />
        <TextField label="DLC" placeholder="jj/mm/aaaa" />
        <TextField label="Quantité" suffix="g" inputMode="numeric" />
        <Select label="Contenant" options={['Bocal 500 g', 'Sachet 1 kg']} />
      </Grid>
      <div>
        <Button variant="primary" size="lg">
          Reconditionner
        </Button>
      </div>
    </Stack>
  ),
  args: {},
};
