import type { Meta, StoryObj } from '@storybook/react';
import { SectionIntro } from './SectionIntro';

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
