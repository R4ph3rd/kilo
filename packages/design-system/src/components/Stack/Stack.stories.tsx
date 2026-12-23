import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from '../Badge/Badge';
import { Stack } from './Stack';

const meta = {
  title: 'Layout/Stack',
  component: Stack,
  tags: ['autodocs'],
} satisfies Meta<typeof Stack>;
export default meta;
type Story = StoryObj<typeof meta>;

const Box = ({ children }: { children: string }) => <Badge tone="lilac">{children}</Badge>;
export const Default: Story = {
  render: (args) => (
    <Stack {...args}>
      <Box>Un</Box>
      <Box>Deux</Box>
      <Box>Trois</Box>
    </Stack>
  ),
  args: { gap: 3 },
};

/** Capped form width (`size-form-w`). */
export const CappedWidth: Story = {
  render: () => (
    <Stack gap={4} maxWidth="size-form-w">
      <Box>Un formulaire ne s'étire pas sur toute la page</Box>
    </Stack>
  ),
};
