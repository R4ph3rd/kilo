import { Button, Container, EmptyState, Grid, Stack } from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { StoreProductCard } from '../components/StoreProductCard';
import { useStore } from '../components/context';
import { t, tCount } from '../i18n';
import { ALL_CATEGORIES, href, navigate } from '../lib/route';
import { searchProducts } from '../lib/search';

export function Search({ q }: { q: string }) {
  const { storefront } = useStore();
  const query = q.trim();
  const results = query ? searchProducts(storefront.products, query) : [];
  return (
    <Container gap={6}>
      <PageTitle
        title={query ? t('search.title', { q: query }) : t('page.search')}
        tabTitle={t('page.search')}
        storeName={storefront.store.name}
      />
      {!query ? (
        <EmptyState icon="search" title={t('search.prompt')}>
          {t('search.promptText')}
        </EmptyState>
      ) : results.length === 0 ? (
        <EmptyState
          icon="search"
          title={t('search.empty')}
          action={
            <Button variant="secondary" onClick={() => navigate(href.category(ALL_CATEGORIES))}>
              {t('search.seeAll')}
            </Button>
          }
        >
          {t('search.emptyText')}
        </EmptyState>
      ) : (
        <Stack gap={4}>
          <small className="caption" role="status">
            {tCount('count.products', results.length)}
          </small>
          <Grid min="size-card-w" gap={4}>
            {results.map((p) => (
              <StoreProductCard key={p.id} product={p} />
            ))}
          </Grid>
        </Stack>
      )}
    </Container>
  );
}
