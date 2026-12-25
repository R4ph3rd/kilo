import {
  CategoryNav,
  Container,
  EmptyState,
  Grid,
  SidebarLayout,
  Stack,
  Button,
  Text,
} from '@kilo/design-system';
import { categoryLabel } from '@kilo/core';
import { PageTitle } from '../components/PageTitle';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { t, tCount } from '../i18n';
import { ALL_CATEGORIES, href, navigate } from '../lib/route';

export function Category({ id }: { id: string }) {
  const { storefront } = useStore();
  const { products, categories } = storefront;
  const storeName = storefront.store.name;
  const current = id === ALL_CATEGORIES ? undefined : categories.find((c) => c.id === id);
  const missing = id !== ALL_CATEGORIES && !current;
  const shown = current
    ? products.filter((p) => p.categoryId === current.id)
    : missing
      ? []
      : products;
  const items = [
    { id: ALL_CATEGORIES, label: t('nav.all'), count: products.length },
    ...categories.map((c) => ({
      id: c.id,
      label: categoryLabel(c.name),
      count: products.filter((p) => p.categoryId === c.id).length,
    })),
  ];
  const title = missing
    ? t('page.notFound')
    : current
      ? categoryLabel(current.name)
      : t('page.category.all');
  return (
    <Container gap={6}>
      <SidebarLayout
        asideLabel={t('nav.categories')}
        aside={
          <CategoryNav
            label={t('nav.categories')}
            items={items}
            value={missing ? undefined : id}
            onChange={(next) => navigate(href.category(next))}
          />
        }
      >
        <Stack gap={4}>
          <PageTitle title={title} storeName={storeName} />
          {!missing && (
            <Text variant="caption" muted>
              {tCount('count.products', shown.length)}
            </Text>
          )}
          {missing ? (
            <EmptyState
              icon="search"
              title={t('category.notFound')}
              action={
                <Button variant="secondary" onClick={() => navigate(href.category(ALL_CATEGORIES))}>
                  {t('search.seeAll')}
                </Button>
              }
            >
              {t('category.notFoundText')}
            </EmptyState>
          ) : shown.length === 0 ? (
            <EmptyState icon="box" title={t('category.empty')}>
              {t('category.emptyText')}
            </EmptyState>
          ) : (
            <Grid min="size-card-w" gap={4}>
              {shown.map((p) => (
                <StoreProductCard key={p.id} product={p} />
              ))}
            </Grid>
          )}
        </Stack>
      </SidebarLayout>
    </Container>
  );
}
