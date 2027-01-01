import type { Meta, StoryObj } from '@storybook/react';
import { SectionIntro } from './SectionIntro';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/SectionIntro',
  component: SectionIntro,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SectionIntro>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    eyebrow: 'Notre boutique',
    headline: 'Quelle que soit votre semaine, on a de quoi la remplir',
    lead: 'Des fruits et légumes de saison, du vrac à la pesée et de la crèmerie fermière.',
  },
};

const home = {
  headline: 'Quelle que soit votre semaine, on a de quoi la remplir',
  lead: 'Du vrac à la pesée, des produits frais et du quotidien : composez votre liste ici, retrouvez tout en rayon.',
};
export const HomePhone: Story = { parameters: phone(), args: home };
export const HomeDesktop: Story = { parameters: desk(720), args: home };
