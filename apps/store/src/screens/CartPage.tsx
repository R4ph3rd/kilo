import { Container, Stack } from '@kilo/design-system';
import { CartLines, CartSummaryBox } from '../components/CartView';
import { PageTitle } from '../components/PageTitle';
import { useStore } from '../components/context';
import { t } from '../i18n';

export function CartPage() {
  const { storefront, cart } = useStore();
  return (
    <Container gap={6}>
      <PageTitle title={t('page.cart')} storeName={storefront.store.name} />
      <Stack gap={4}>
        <CartLines />
        {cart.lines.length > 0 && <CartSummaryBox />}
      </Stack>
    </Container>
  );
}
