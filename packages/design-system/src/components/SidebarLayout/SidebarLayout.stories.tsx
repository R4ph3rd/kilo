import type { Meta, StoryObj } from '@storybook/react';
import { CategoryNav } from '../CategoryNav/CategoryNav';
import { Container } from '../Container/Container';
import { Grid } from '../Grid/Grid';
import { ProductCard } from '../ProductCard/ProductCard';
import { SidebarLayout } from './SidebarLayout';

const meta = {
  title: 'Layout/SidebarLayout',
  component: SidebarLayout,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof SidebarLayout>;
export default meta;
type Story = StoryObj<typeof meta>;

export const CategoriesAndProducts: Story = {
  args: { aside: null, children: null },
  render: () => (
    <Container>
      <SidebarLayout
        asideLabel="Catégories"
        aside={
          <CategoryNav
            label="Catégories"
            value="fruits"
            items={[
              { id: 'all', label: 'Tout', count: 6 },
              { id: 'fruits', label: 'Fruits', count: 3 },
              { id: 'legumes', label: 'Légumes', count: 3 },
            ]}
          />
        }
      >
        <Grid min="size-card-w" gap={4}>
          <ProductCard name="Pommes Gala" category="fruits" price={3_200_000} unit="kg" />
          <ProductCard name="Poires" category="fruits" price={3_900_000} unit="kg" stock="low" />
          <ProductCard name="Carottes" category="legumes" price={2_100_000} unit="kg" />
        </Grid>
      </SidebarLayout>
    </Container>
  ),
};
