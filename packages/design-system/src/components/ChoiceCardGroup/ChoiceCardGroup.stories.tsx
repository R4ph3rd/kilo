import type { Meta, StoryObj } from '@storybook/react';
import { ChoiceCardGroup } from './ChoiceCardGroup';

const meta = {
  title: 'Setup/ChoiceCardGroup',
  component: ChoiceCardGroup,
  tags: ['autodocs'],
  args: {
    label: 'Comment voulez-vous commencer ?',
    options: [
      {
        value: 'empty',
        title: 'Magasin vide',
        description: 'Vous créez vos propres produits.',
        icon: 'box',
      },
      {
        value: 'bulk',
        title: "Jeu d'essai vrac",
        description: 'Des bacs et des produits pour essayer.',
        icon: 'scale',
      },
      {
        value: 'greens',
        title: "Jeu d'essai primeur",
        description: 'Des fruits et légumes pour essayer.',
        icon: 'leaf',
      },
    ],
  },
} satisfies Meta<typeof ChoiceCardGroup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const NothingSelected: Story = {};
export const Selected: Story = { args: { defaultValue: 'bulk' } };
export const Disabled: Story = { args: { defaultValue: 'empty', disabled: true } };
export const OneOptionDisabled: Story = {
  args: {
    options: [
      { value: 'empty', title: 'Magasin vide', icon: 'box' },
      { value: 'bulk', title: "Jeu d'essai vrac", icon: 'scale', disabled: true },
    ],
  },
};
