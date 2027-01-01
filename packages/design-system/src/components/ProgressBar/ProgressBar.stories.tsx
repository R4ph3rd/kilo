import type { Meta, StoryObj } from '@storybook/react';
import { ProgressBar } from './ProgressBar';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Feedback/ProgressBar',
  component: ProgressBar,
  tags: ['autodocs'],
} satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Determinate: Story = {
  args: { label: 'Chargement du jeu d’essai', value: 45, max: 100, showValue: true },
};
export const Indeterminate: Story = { args: { label: 'Installation en cours' } };

const opening = { label: 'Chargement de la boutique' };
export const OpeningPhone: Story = { parameters: phone(), args: opening };
export const OpeningDesktop: Story = { parameters: desk(), args: opening };
