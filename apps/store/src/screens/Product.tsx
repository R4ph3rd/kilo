import { useState } from 'react';
import {
  ActionFeedback,
  Badge,
  Button,
  Container,
  EmptyState,
  Inline,
  PriceTag,
  ProductDetail,
  ProductImage,
  QuantityStepper,
  SegmentedControl,
  Stack,
  eur,
  Text,
} from '@kilo/design-system';
import { PageTitle } from '../components/PageTitle';
import { useStore } from '../components/context';
import { t } from '../i18n';
import { productCardLabels } from '../i18n/labels';
import {
  DEFAULT_WEIGHT_G,
  currentPrice,
  weightLabel,
  weightOptions,
  weightPrice,
} from '../lib/money';
import { ALL_CATEGORIES, href, navigate } from '../lib/route';

const OPTIONS = weightOptions().map((o) => ({ value: String(o.value), label: o.label }));

export function Product({ id }: { id: string }) {
  const { storefront, cart, categoryOf, imageSrc } = useStore();
  const product = storefront.products.find((p) => p.id === id);
  const [quantity, setQuantity] = useState(1);
  const [picked, setPicked] = useState<number | null>(null);
  const [feedback, setFeedback] = useState({ message: '', key: 0 });
  const storeName = storefront.store.name;

  if (!product) {
    return (
      <Container gap={6}>
        <PageTitle title={t('page.notFound')} storeName={storeName} />
        <EmptyState
          icon="search"
          title={t('product.notFound')}
          action={
            <Button variant="secondary" onClick={() => navigate(href.category(ALL_CATEGORIES))}>
              {t('product.back')}
            </Button>
          }
        >
          {t('product.notFoundText')}
        </EmptyState>
      </Container>
    );
  }

  const line = cart.find('product', product.id);
  const weighed = product.unit === 'kg';
  const out = product.availability === 'out';
  const weight = picked ?? line?.state.weight ?? DEFAULT_WEIGHT_G;
  const estimate = weightPrice(currentPrice(product), weight);
  const confirm = (message: string) => setFeedback((f) => ({ message, key: f.key + 1 }));

  return (
    <Container gap={6}>
      <Inline>
        <Button
          variant="ghost"
          icon="chevron-left"
          onClick={() => navigate(href.category(product.categoryId))}
        >
          {t('product.back')}
        </Button>
      </Inline>
      <ProductDetail
        media={
          <ProductImage
            src={imageSrc(product.imageId)}
            generated={product.imageGenerated}
            caption={t('image.aiCaption')}
            badgeLabel={t('image.aiBadge')}
            alt={product.name}
            category={categoryOf(product.categoryId)}
            ratio="square"
            eager
            dimmed={out}
          />
        }
      >
        <Stack gap={4}>
          <PageTitle title={product.name} storeName={storeName} />
          <PriceTag
            size="lg"
            price={product.priceTtcMicros}
            promoPrice={product.promo?.priceTtcMicros}
            unit={weighed ? 'kg' : 'pièce'}
          />
          <Inline>
            {product.availability === 'in_stock' && (
              <Badge tone="leaf" icon="check">
                {t('product.inStock')}
              </Badge>
            )}
            {product.availability === 'low' && (
              <Badge tone="amber" icon="alert">
                {t('product.low')}
              </Badge>
            )}
            {out && <Badge tone="neutral">{t('product.out')}</Badge>}
          </Inline>
          {product.description && <Text>{product.description}</Text>}
          {weighed && !out && (
            <Stack gap={2}>
              <SegmentedControl
                label={productCardLabels.weight}
                block
                options={OPTIONS}
                value={String(weight)}
                onChange={(v) => setPicked(Number(v))}
              />
              <Text>
                <strong data-testid="weight-estimate">{'≈\u00a0' + eur(estimate)}</strong>
                {' · '}
                {t('product.estimate', { weight: weightLabel(weight) })}
              </Text>
              <Text variant="caption" muted>
                {t('product.realWeight')}
              </Text>
            </Stack>
          )}
          {!weighed && !out && (
            <QuantityStepper
              label={t('product.quantity')}
              value={quantity}
              min={1}
              max={99}
              onChange={setQuantity}
            />
          )}
          {line && (
            <Text variant="caption" muted data-testid="already-in-cart">
              {t('product.alreadyInCart')}
            </Text>
          )}
          {out ? (
            <Button variant="secondary" disabled>
              {t('product.unavailable')}
            </Button>
          ) : (
            <Button
              icon="cart"
              size="lg"
              onClick={() => {
                if (weighed) cart.addProduct(product, { weight });
                else cart.addProduct(product, { quantity });
                confirm(weighed && line ? t('product.updated') : t('product.added'));
              }}
            >
              {weighed && line ? t('product.update') : t('product.addToCart')}
            </Button>
          )}
          <ActionFeedback message={feedback.message} triggerKey={feedback.key} />
        </Stack>
      </ProductDetail>
    </Container>
  );
}
