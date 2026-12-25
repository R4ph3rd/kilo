import type { Meta, StoryObj } from '@storybook/react';
import { PromptBlock } from '../PromptBlock/PromptBlock';
import { Text } from '../Text/Text';
import { GuideSteps } from './GuideSteps';

const meta = {
  title: 'Navigation/GuideSteps',
  component: GuideSteps,
  tags: ['autodocs'],
} satisfies Meta<typeof GuideSteps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SiteGuide: Story = {
  args: {
    label: 'Personnaliser mon site',
    steps: [
      { title: 'Récupérer le modèle', children: <Text>Créez votre copie du modèle.</Text> },
      {
        title: 'Changer les couleurs',
        children: (
          <PromptBlock
            title="Demande à coller"
            text="Change la couleur principale du site en vert sapin, sans toucher au reste."
          />
        ),
      },
      { title: 'Publier' },
    ],
  },
};
