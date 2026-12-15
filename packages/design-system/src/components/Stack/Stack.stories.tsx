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
