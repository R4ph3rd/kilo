import type { Meta, StoryObj } from '@storybook/react';
import { PromptBlock } from './PromptBlock';

const meta = {
  title: 'Actions/PromptBlock',
  component: PromptBlock,
  tags: ['autodocs'],
} satisfies Meta<typeof PromptBlock>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Prompt: Story = {
  args: {
    title: 'Changer les polices',
    description: 'À coller dans votre assistant, à la racine du projet.',
    text: 'Dans site/site.config.json, remplace la police des titres.\nNe modifie aucun autre fichier, puis lance la vérification.',
  },
};
export const LongLine: Story = {
  args: { title: 'Commande', text: 'pnpm site:check --config site/site.config.json '.repeat(6) },
};
