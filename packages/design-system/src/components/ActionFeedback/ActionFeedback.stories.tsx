import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { ActionFeedback } from './ActionFeedback';
import { Button } from '../Button/Button';
import { Inline } from '../Inline/Inline';

const meta = {
  title: 'Feedback/ActionFeedback',
  component: ActionFeedback,
  tags: ['autodocs'],
} satisfies Meta<typeof ActionFeedback>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = { args: { message: 'Prix de « Abricots » enregistré' } };
export const Error: Story = { args: { tone: 'error', message: 'Prix minimal : 5,70 €/kg' } };

function NextToButton() {
  const [n, setN] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Inline gap={3}>
      <Button
        variant="primary"
        onClick={() => {
          setMsg('Prix enregistré');
          setN(n + 1);
        }}
      >
        Enregistrer
      </Button>
      <ActionFeedback message={msg} triggerKey={n} onDismiss={() => setMsg(null)} />
    </Inline>
  );
}

/** Click: the confirmation appears beside the button, then goes away after 2,5 s. */
export const NextToTheButton: Story = { args: {}, render: () => <NextToButton /> };
