import type { Meta, StoryObj } from '@storybook/react';
import { StepIndicator } from './StepIndicator';

const meta = {
  title: 'Navigation/StepIndicator',
  component: StepIndicator,
  tags: ['autodocs'],
} satisfies Meta<typeof StepIndicator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Receiving: Story = {
  args: { current: 1, steps: ['Fournisseur', 'Scan des colis', 'Validation'] },
};
