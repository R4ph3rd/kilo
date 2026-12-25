import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from './badge';
import { Button } from './button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './card';

// Internal base layer (src/ui): documented here, never imported by apps (R-M6).
const meta = {
  title: 'Foundations/Base shadcn (interne)',
  tags: ['autodocs'],
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Carte: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Lentilles vertes du Puy</CardTitle>
        <CardDescription>En vrac, à la pesée.</CardDescription>
      </CardHeader>
      <CardContent>6,30 € /kg</CardContent>
      <CardFooter>
        <Button block>Ajouter</Button>
      </CardFooter>
    </Card>
  ),
};

export const BoutonsEtBadges: Story = {
  render: () => (
    <div className="kl-row">
      <Button>Principal</Button>
      <Button variant="secondary">Secondaire</Button>
      <Button asChild variant="ghost">
        <a href="#/">Lien habillé en bouton</a>
      </Button>
      <Badge tone="leaf">En stock</Badge>
      <Badge tone="amber">Bientôt épuisé</Badge>
    </div>
  ),
};
