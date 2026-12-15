import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from './Badge';

const meta = {
  title: 'Feedback/Badge',
  component: Badge,
  tags: ['autodocs'],
} satisfies Meta<typeof Badge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = { args: { children: '12/01/2027' } };
export const Tones: Story = {
  args: { children: 'Badge' },
  render: () => (
    <div className="kl-row">
      <Badge tone="leaf">En stock</Badge>
      <Badge tone="amber" icon="alert">
        Stock bas
      </Badge>
      <Badge tone="danger">Rupture</Badge>
      <Badge tone="info">Nouveau fournisseur</Badge>
      <Badge tone="lilac">Vrac</Badge>
      <Badge tone="blush">Top</Badge>
      <Badge tone="citrus">À écouler</Badge>
    </div>
  ),
};
