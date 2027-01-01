import type { Meta, StoryObj } from '@storybook/react';
import { Grid } from '../Grid/Grid';
import { storeCategories } from '../CategoryIllustration/CategoryIllustration';
import { CategoryTile } from './CategoryTile';
import pomme from '../../storefront/photos/pomme-rouge.webp';
import { desk, phone } from '../../storefront/screenStates';

const meta = {
  title: 'Storefront/CategoryTile',
  component: CategoryTile,
  tags: ['autodocs'],
  args: { label: 'Fruits', category: 'fruits', href: '#/fruits', count: 24 },
} satisfies Meta<typeof CategoryTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithCutOut: Story = { args: { imageSrc: pomme } };
export const WithoutCount: Story = { args: { count: undefined } };
export const Rayons: Story = {
  render: () => (
    <Grid min="size-card-w" gap={4}>
      {storeCategories.map((c, i) => (
        <CategoryTile key={c} label={c} category={c} href={'#/' + c} count={i * 3 + 1} />
      ))}
    </Grid>
  ),
};

/** The departments on the home page: a row on a phone, a column of the grid on a desktop. */
const fruit = { label: 'Fruits', count: 4, imageSrc: pomme };
const bare = { label: 'Épicerie', category: 'epicerie' as const, count: 3, imageSrc: undefined };
export const HomePhotoPhone: Story = { parameters: phone(), args: fruit };
export const HomePhotoDesktop: Story = { parameters: desk(227), args: fruit };
export const HomeNoPhotoPhone: Story = { parameters: phone(), args: bare };
export const HomeNoPhotoDesktop: Story = { parameters: desk(227), args: bare };
