import type { Meta, StoryObj } from '@storybook/react';
import { iconNames } from './icons';
import { Icon } from './Icon';

const meta = {
  title: 'Foundations/Icon',
  component: Icon,
  tags: ['autodocs'],
} satisfies Meta<typeof Icon>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { name: 'search', size: 24, label: 'Rechercher' } };

export const Set: Story = {
  args: { name: 'search' },
  render: () => (
    <div className="kl-row">
      {iconNames.map((n) => (
        <Icon key={n} name={n} size={24} label={n} />
      ))}
    </div>
  ),
};
