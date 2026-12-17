import type { Meta, StoryObj } from '@storybook/react';
import { Panel } from '../Panel/Panel';
import { Container } from './Container';

const meta = {
  title: 'Layout/Container',
  component: Container,
  tags: ['autodocs'],
} satisfies Meta<typeof Container>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Column: Story = {
  args: { gap: 6, children: null },
  render: (args) => (
    <Container {...args}>
      <Panel title="Section 1">Contenu</Panel>
      <Panel title="Section 2">Contenu</Panel>
    </Container>
  ),
};
