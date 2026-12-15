import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { Inline } from './Inline';

const meta = {
  title: 'Layout/Inline',
  component: Inline,
  tags: ['autodocs'],
} satisfies Meta<typeof Inline>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Inline {...args}>
      <Button>Valider</Button>
      <Button variant="secondary">En attente</Button>
      <Button variant="ghost">Ignorer</Button>
    </Inline>
  ),
  args: { gap: 3 },
};
export const SpaceBetween: Story = { ...Default, args: { gap: 3, justify: 'between' } };
