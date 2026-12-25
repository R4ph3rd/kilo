import { useState } from 'react';
import type { StorefrontProduct } from '@kilo/core';
import { ProductCard } from '@kilo/design-system';
import { t } from '../i18n';
import { aiImageLabels, productCardLabels } from '../i18n/labels';
import { DEFAULT_WEIGHT_G, currentPrice, weightOptions, weightPrice } from '../lib/money';
import { href } from '../lib/route';
import { useStore } from './context';

const STOCK = { in_stock: 'ok', low: 'low', out: 'out' } as const;
const OPTIONS = weightOptions();

/** A catalogue card wired to the cart: add, quantity or weight, with the confirmation under the button. */
export function StoreProductCard({ product }: { product: StorefrontProduct }) {
  const { cart, categoryOf, imageSrc } = useStore();
  const line = cart.find('product', product.id);
  const weighed = product.unit === 'kg';
  const [pickedWeight, setPickedWeight] = useState<number | null>(null);
  const [feedback, setFeedback] = useState({ message: '', key: 0 });
  // A weight picked on this card wins over the weight stored in the cart line.
  const weight = pickedWeight ?? line?.state.weight ?? DEFAULT_WEIGHT_G;
  const out = product.availability === 'out';

  const confirm = (message: string) => setFeedback((f) => ({ message, key: f.key + 1 }));

  return (
    <ProductCard
      data-testid={`product-card-${product.id}`}
      name={product.name}
      description={product.description || undefined}
      imageSrc={imageSrc(product.imageId)}
      imageGenerated={product.imageGenerated}
      {...aiImageLabels}
      category={categoryOf(product.categoryId)}
      price={product.priceTtcMicros}
      promoPrice={product.promo?.priceTtcMicros}
      unit={weighed ? 'kg' : 'pièce'}
      stock={STOCK[product.availability]}
      href={href.product(product.id)}
      labels={productCardLabels}
      feedback={feedback.message}
      feedbackKey={feedback.key}
      {...(weighed
        ? {
            weightOptions: OPTIONS,
            weight,
            onWeightChange: setPickedWeight,
            estimatedTotal: weightPrice(currentPrice(product), weight),
            inCart: !!line,
            onAdd: () => {
              if (out) return;
              cart.addProduct(product, { weight });
              confirm(line ? t('product.updated') : t('product.added'));
            },
          }
        : {
            quantity: line?.state.quantity ?? 0,
            onAdd: () => {
              if (out) return;
              cart.addProduct(product);
              confirm(t('product.added'));
            },
            onQuantityChange: (n: number) => {
              if (!line) return;
              if (n <= 0) cart.remove([line.state.key]);
              else cart.setQuantity(line.state.key, n);
            },
          })}
    />
  );
}
