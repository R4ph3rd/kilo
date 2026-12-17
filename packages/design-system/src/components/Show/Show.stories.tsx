import type { Meta, StoryObj } from '@storybook/react';
import { Banner } from '../Banner/Banner';
import { Show } from './Show';

const meta = {
  title: 'Layout/Show',
  component: Show,
  tags: ['autodocs'],
} satisfies Meta<typeof Show>;
export default meta;
type Story = StoryObj<typeof meta>;

export const MobileOrDesktop: Story = {
  args: { children: null },
  render: () => (
    <>
      <Show below="md">
        <Banner tone="info" title="Mobile">
          Affiché sous 768 px de large.
        </Banner>
      </Show>
      <Show above="md">
        <Banner tone="success" title="Bureau">
          Affiché à partir de 768 px de large.
        </Banner>
      </Show>
    </>
  ),
};
