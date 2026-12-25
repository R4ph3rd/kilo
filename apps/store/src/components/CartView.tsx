import {
  Banner,
  Button,
  CartLine,
  CartSummary,
  EmptyState,
  Stack,
  Text,
} from '@kilo/design-system';
import { t } from '../i18n';
import { cartLineLabels, cartSummaryLabels } from '../i18n/labels';
import { basketLines, orderableLines } from '../lib/checkout';
import { DEFAULT_WEIGHT_G, weightOptions } from '../lib/money';
import { href, navigate } from '../lib/route';
import { useStore } from './context';

const OPTIONS = weightOptions();

/** Lines of the cart (or the empty state), and the banner for lines that went away. Used by the drawer and the cart page. */
export function CartLines({ inDrawer = false }: { inDrawer?: boolean }) {
  const { cart, categoryOf, imageSrc, closeCart, orderingOpen } = useStore();
  const available = cart.lines.filter((l) => l.status === 'ok');
  const gone = cart.lines.filter((l) => l.status !== 'ok');

  if (cart.lines.length === 0) {
    return (
      <EmptyState
        icon="cart"
        title={t('cart.empty')}
        action={
          <Button
            variant="secondary"
            onClick={() => {
              closeCart();
              navigate(href.category('all'));
            }}
          >
            {t('cart.browse')}
          </Button>
        }
      >
        {t('cart.emptyText')}
      </EmptyState>
    );
  }
  return (
    <Stack gap={4}>
      {orderingOpen && <BasketNotice />}
      {gone.length > 0 && (
        <Banner
          tone="warning"
          title={t('cart.unavailableTitle')}
          data-testid="cart-unavailable"
          action={
            <Button variant="secondary" onClick={() => cart.remove(gone.map((l) => l.state.key))}>
              {t('cart.removeUnavailable')}
            </Button>
          }
        >
          {t('cart.unavailableText', { names: gone.map((l) => l.state.name).join(', ') })}
        </Banner>
      )}
      {available.map((l) => {
        const category = l.product ? categoryOf(l.product.categoryId) : 'autre';
        return (
          <CartLine
            key={l.state.key}
            data-testid={`cart-line-${l.state.key}`}
            name={l.product?.name ?? l.basket?.title ?? l.state.name}
            imageSrc={imageSrc(l.product?.imageId ?? l.basket?.imageId)}
            category={category}
            unitPrice={l.unitPrice}
            unit={l.weighed ? 'kg' : l.product ? 'pièce' : undefined}
            labels={cartLineLabels}
            lineTotal={l.lineTotal}
            estimated={l.estimated}
            onRemove={() => cart.remove([l.state.key])}
            {...(l.weighed
              ? {
                  weightOptions: OPTIONS,
                  weight: l.state.weight ?? DEFAULT_WEIGHT_G,
                  onWeightChange: (g: number) => cart.setWeight(l.state.key, g),
                }
              : {
                  quantity: l.state.quantity,
                  onQuantityChange: (n: number) => cart.setQuantity(l.state.key, n),
                })}
          />
        );
      })}
      {inDrawer && (
        <Button
          variant="ghost"
          onClick={() => {
            closeCart();
            navigate(href.cart());
          }}
        >
          {t('cart.open')}
        </Button>
      )}
    </Stack>
  );
}

/** Baskets cannot be ordered online (D11): say so wherever the cart or the order shows. */
export function BasketNotice() {
  const { cart } = useStore();
  const baskets = basketLines(cart.lines);
  if (baskets.length === 0) return null;
  return (
    <Banner tone="info" title={t('cart.basketTitle')} data-testid="cart-baskets">
      {t('cart.basketText', {
        names: baskets.map((l) => l.basket!.title).join(', '),
      })}
    </Banner>
  );
}

/** Subtotal and the one main action, « Commander »: the checkout when the store takes orders. */
export function CartSummaryBox() {
  const { cart, showNotice, closeCart, orderingOpen } = useStore();
  const nothingToOrder = orderingOpen && orderableLines(cart.lines).length === 0;
  return (
    <CartSummary
      data-testid="cart-summary"
      itemsCount={cart.totals.count}
      subtotal={cart.totals.subtotal}
      estimated={cart.totals.estimated}
      ctaLabel={t('cart.checkout')}
      ctaDisabled={cart.totals.count === 0 || nothingToOrder}
      onCta={() => {
        if (!orderingOpen) return showNotice();
        closeCart();
        navigate(href.checkout());
      }}
      labels={cartSummaryLabels}
      note={
        <Text variant="caption" muted>
          {t(orderingOpen ? 'cart.note.order' : 'cart.note')}
        </Text>
      }
    />
  );
}
