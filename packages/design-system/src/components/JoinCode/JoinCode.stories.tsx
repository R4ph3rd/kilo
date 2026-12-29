import type { Meta, StoryObj } from '@storybook/react';
import { Button } from '../Button/Button';
import { JoinCode } from './JoinCode';

const meta = {
  title: 'Setup/JoinCode',
  component: JoinCode,
  tags: ['autodocs'],
  args: {
    label: 'Code à taper sur le nouvel appareil',
    code: '482913',
    hint: 'Valable une seule fois.',
  },
} satisfies Meta<typeof JoinCode>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Countdown: Story = { args: { countdown: 'Expire dans 9:32' } };
export const Expired: Story = {
  args: {
    expired: true,
    action: (
      <Button variant="secondary" icon="plus">
        Nouveau code
      </Button>
    ),
  },
};
