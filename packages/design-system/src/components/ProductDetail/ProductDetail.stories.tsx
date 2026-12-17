import type { Meta, StoryObj } from '@storybook/react';
import { Badge } from '../Badge/Badge';
import { Button } from '../Button/Button';
import { Container } from '../Container/Container';
import { Grid } from '../Grid/Grid';
import { PriceTag } from '../PriceTag/PriceTag';
import { ProductCard } from '../ProductCard/ProductCard';
import { ProductImage } from '../ProductImage/ProductImage';
import { SegmentedControl } from '../SegmentedControl/SegmentedControl';
import { Text } from '../Text/Text';
import { ProductDetail } from './ProductDetail';

const meta = {
  title: 'Storefront/Product',
  component: ProductDetail,
  parameters: { layout: 'fullscreen' },
  args: { media: null, children: null },
} satisfies Meta<typeof ProductDetail>;
export default meta;
type Story = StoryObj<typeof meta>;

function Page() {
  return (
    <Container>
      <ProductDetail
        media={
          <ProductImage alt="Lentilles vertes du Puy" category="vrac-sale" ratio="square" eager />
        }
        aside={
          <Text variant="caption" muted>
            Retrait en magasin, paiement sur place.
          </Text>
        }
        footer={
          <Grid min="size-card-w" gap={4}>
            <ProductCard
              name="Amandes entières"
              category="vrac-sale"
              price={14_900_000}
              unit="kg"
            />
            <ProductCard name="Pommes Gala" category="fruits" price={3_200_000} unit="kg" />
          </Grid>
        }
      >
        <h1 className="title">Lentilles vertes du Puy</h1>
        <Badge tone="leaf" icon="check">
          En stock
        </Badge>
        <PriceTag price={6_300_000} unit="kg" size="lg" />
        <Text>En vrac, à la pesée. Petites lentilles vertes, fermes à la cuisson.</Text>
        <SegmentedControl
          label="Poids"
          block
          defaultValue="500"
          options={[
            { value: '250', label: '250 g' },
            { value: '500', label: '500 g' },
            { value: '1000', label: '1 kg' },
          ]}
        />
        <Text variant="caption" muted>
          Prix au poids réel
        </Text>
        <Button size="lg" icon="plus" block>
          Ajouter 500 g
        </Button>
      </ProductDetail>
    </Container>
  );
}
export const Mobile: Story = {
  render: () => <Page />,
  parameters: { viewport: { defaultViewport: 'kiloMobile' } },
};
export const Desktop: Story = {
  render: () => <Page />,
  parameters: { viewport: { defaultViewport: 'kiloDesktop' } },
};
