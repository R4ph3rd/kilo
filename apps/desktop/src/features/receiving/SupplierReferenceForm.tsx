import { Badge, Banner, Button, Grid, Inline, Panel, Stack, TextField } from '@kilo/design-system';
import { useLayoutEffect, useState } from 'react';
import { t } from '../../i18n';
import { parsePriceMicros, parseWhole } from '../../lib/format';
import { priceErrorMessage } from './priceError';

export interface ReferenceSuggestion {
  /** Pack size as typed: grams for kg products, pieces for piece products. Empty when unknown. */
  packSize: string;
  /** Purchase price of one pack, as typed (up to 4 decimals). Empty when unknown. */
  price: string;
  /** True when the values come from another supplier's reference. */
  fromOther: boolean;
}

export interface ReferenceValues {
  /** Grams for kg products, milli-units for piece products. */
  packSizeAmount: number;
  priceMicros: number;
}

/**
 * Reference of a known product for a new supplier. Pack size and price are suggestions copied from
 * another supplier: the receiver confirms or edits them before the reference exists.
 */
export function SupplierReferenceForm({
  product,
  supplier,
  saleUnit,
  suggestion,
  onSubmit,
  onCancel,
  busy = false,
  onDraft,
}: {
  product: string;
  supplier: string;
  saleUnit: 'kg' | 'piece';
  suggestion: ReferenceSuggestion;
  onSubmit: (values: ReferenceValues) => void;
  onCancel: () => void;
  /** The reference is being written. */
  busy?: boolean;
  /** Whether anything differs from the suggestion. */
  onDraft?: (draft: { changed: boolean }) => void;
}) {
  const [packSize, setPackSize] = useState(suggestion.packSize);
  const [price, setPrice] = useState(suggestion.price);
  const [errors, setErrors] = useState<{ packSize?: string; price?: string }>({});

  useLayoutEffect(() => {
    onDraft?.({ changed: packSize !== suggestion.packSize || price !== suggestion.price });
  });

  const submit = () => {
    const e: { packSize?: string; price?: string } = {};
    const size = parseWhole(packSize);
    if (size === null) e.packSize = t('receiving.product.err.packSize');
    const parsed = parsePriceMicros(price);
    if (!parsed.ok) e.price = priceErrorMessage(parsed.error);
    setErrors(e);
    if (size === null || !parsed.ok) return;
    onSubmit({
      packSizeAmount: saleUnit === 'kg' ? size : size * 1000,
      priceMicros: parsed.micros,
    });
  };

  return (
    <Panel raised data-testid="reference-form">
      <Stack gap={4}>
        <Inline justify="between" align="center">
          <b className="heading">{t('receiving.other.title')}</b>
          <Badge tone="amber">{t('receiving.match.gtin')}</Badge>
        </Inline>
        <small className="caption">{t('receiving.other.body', { product, supplier })}</small>
        {suggestion.fromOther && (
          <Banner tone="warning" title={t('receiving.other.suggested')}>
            {t('receiving.other.suggestedBody')}
          </Banner>
        )}
        <Grid min="size-ticket-w" gap={4}>
          <TextField
            disabled={busy}
            label={t(
              saleUnit === 'kg'
                ? 'receiving.product.packSize.kg'
                : 'receiving.product.packSize.piece',
            )}
            inputMode="numeric"
            value={packSize}
            onChange={(ev) => setPackSize(ev.target.value)}
            error={errors.packSize}
          />
          <TextField
            disabled={busy}
            label={t('receiving.product.price')}
            suffix={t('receiving.line.priceSuffix')}
            inputMode="decimal"
            value={price}
            onChange={(ev) => setPrice(ev.target.value)}
            error={errors.price}
          />
        </Grid>
        <Inline justify="end">
          <Button disabled={busy} variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button disabled={busy} variant="primary" icon="check" onClick={submit}>
            {t('receiving.other.confirm')}
          </Button>
        </Inline>
      </Stack>
    </Panel>
  );
}
