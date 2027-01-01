import type { Meta, StoryObj } from '@storybook/react';
import { StepIndicator } from './StepIndicator';
import { desk } from '../../storefront/screenStates';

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

/** The steps of receiving (three) and of the installer (seven), at each position. */
const receiving = ['Scanner', 'Vérifier', 'Valider'];
const installer = [
  'Bienvenue',
  'Base de données',
  'Vérifications',
  'Comptes',
  'Récapitulatif',
  'Installation',
  'Terminé',
];
export const TillReceiving1: Story = {
  parameters: desk(1128),
  args: { steps: receiving, current: 0 },
};
export const TillReceiving2: Story = {
  parameters: desk(1128),
  args: { steps: receiving, current: 1 },
};
export const TillReceiving3: Story = {
  parameters: desk(1128),
  args: { steps: receiving, current: 2 },
};
export const PhoneReceiving: Story = {
  parameters: desk(238),
  args: { steps: receiving, current: 0 },
};
export const Installer1: Story = { parameters: desk(1232), args: { steps: installer, current: 0 } };
export const Installer2: Story = { parameters: desk(1232), args: { steps: installer, current: 1 } };
export const Installer3: Story = { parameters: desk(1232), args: { steps: installer, current: 2 } };
export const Installer4: Story = { parameters: desk(1232), args: { steps: installer, current: 3 } };
export const Installer5: Story = { parameters: desk(1232), args: { steps: installer, current: 4 } };
export const Installer6: Story = { parameters: desk(1232), args: { steps: installer, current: 5 } };
export const Installer7: Story = { parameters: desk(1232), args: { steps: installer, current: 6 } };
