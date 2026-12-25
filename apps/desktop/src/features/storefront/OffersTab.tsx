import { STOREFRONT_DESCRIPTION_MAX, STOREFRONT_TITLE_MAX, type StorefrontOffer } from '@kilo/core';
import {
  ActionFeedback,
  Badge,
  Banner,
  Button,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  eur,
  Inline,
  KeyValueList,
  Panel,
  SegmentedControl,
  Select,
  Stack,
  TextArea,
  TextField,
} from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDateTime, microsToInput, parsePriceMicros, parseWhole } from '../../lib/format';
import { bpsToInput, parsePercentBps } from '../management/presetForm';
import { Provisional } from '../Provisional';
import { AiAvailability, GenerateMissing, ImageStatusCell } from './AiImageControls';
import { useStorefrontData } from './data';
import { ImagePicker } from './ImagePicker';
import { imageStatusOf, jobOf } from './imageStatus';
import {
  basketBelowTarget,
  basketRegularMicros,
  percentMarginWarnings,
  savingPercent,
} from './margin';
import { defaultPeriod, PeriodFields, periodOf, periodToUtc, type PeriodDraft } from './period';
import { useAiImages } from './useAiImages';

type Kind = 'basket' | 'percent';
interface ItemDraft {
  productId: string;
  qty: string;
}
interface Draft {
  id: string | null;
  kind: Kind;
  title: string;
  description: string;
  period: PeriodDraft;
  imageId: string | undefined;
  items: ItemDraft[];
  price: string;
  productIds: string[];
  percent: string;
}
type FormError = 'title' | 'period' | 'items' | 'quantity' | 'price' | 'products' | 'percent';

const blank = (): Draft => ({
  id: null,
  kind: 'basket',
  title: '',
  description: '',
  period: defaultPeriod(),
  imageId: undefined,
  items: [],
  price: '',
  productIds: [],
  percent: '',
});

const PERCENT_MAX_BPS = 9000;

export function OffersTab() {
  const { kilo } = useServices();
  const { products, base, token, imageSrc, basis } = useStorefrontData();
  const offers = useKiloQuery(async (k) => k.queries.storefrontOffers({ includeRemoved: true }));
  const ai = useAiImages();
  const stale = useKiloQuery(async (k) => k.queries.staleGeneratedImages());
  const generatedImages = useKiloQuery(async (k) => {
    const out: Record<string, string> = {};
    for (const o of await k.queries.storefrontOffers()) {
      const image = await k.queries.storefrontOfferImage(o.id);
      if (image?.generated) out[o.id] = image.imageId;
    }
    return out;
  });
  const [showRemoved, setShowRemoved] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState<FormError | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const [retiring, setRetiring] = useState<StorefrontOffer | null>(null);
  const [saved, setSaved] = useState('');
  const [savedKey, setSavedKey] = useState(0);
  const [retired, setRetired] = useState('');
  const [retiredKey, setRetiredKey] = useState(0);
  const [pickProduct, setPickProduct] = useState('');
  const [pickCategory, setPickCategory] = useState('');

  if (!kilo || !offers || !products || !basis) return null;
  const nowIso = new Date().toISOString();
  const list = offers.filter((o) => showRemoved || !o.removed);
  const categories = [...new Set(products.map((p) => p.category))].sort();
  const nameOf = (id: string) => products.find((p) => p.productId === id)?.name ?? id;
  const unitOf = (id: string) => products.find((p) => p.productId === id)?.saleUnit ?? 'piece';

  const patch = (p: Partial<Draft>) => editing && setEditing({ ...editing, ...p });
  const open = (d: Draft) => {
    setSaved('');
    setError(null);
    setFault(null);
    setEditing(d);
  };

  const draftOf = (o: StorefrontOffer): Draft => ({
    ...blank(),
    id: o.id,
    kind: o.kind,
    title: o.title,
    description: o.description,
    period: periodOf(o.validFrom, o.validTo),
    imageId: o.imageId,
    ...(o.kind === 'basket'
      ? {
          items: o.items.map((i) => ({
            productId: i.productId,
            qty: String(unitOf(i.productId) === 'kg' ? i.quantity : i.quantity / 1000),
          })),
          price: microsToInput(o.priceTtcMicros),
        }
      : { productIds: o.productIds, percent: bpsToInput(o.percentBps) }),
  });

  /** Quantities typed (grams or pieces) to stored grams or milli-units, null if any is invalid. */
  const itemsOf = (d: Draft): { productId: string; quantity: number }[] | null => {
    const out: { productId: string; quantity: number }[] = [];
    for (const i of d.items) {
      const n = parseWhole(i.qty);
      if (n === null) return null;
      out.push({ productId: i.productId, quantity: unitOf(i.productId) === 'kg' ? n : n * 1000 });
    }
    return out;
  };

  const parsedItems = editing?.kind === 'basket' ? itemsOf(editing) : null;
  const regular =
    parsedItems && parsedItems.length > 0 ? basketRegularMicros(parsedItems, basis) : null;
  const priceParsed = editing ? parsePriceMicros(editing.price) : null;
  const price = priceParsed?.ok ? priceParsed.micros : null;
  const percentBps = editing ? parsePercentBps(editing.percent) : null;
  const warnNames =
    editing?.kind === 'percent' &&
    percentBps !== null &&
    percentBps >= 1 &&
    percentBps <= PERCENT_MAX_BPS
      ? percentMarginWarnings(editing.productIds, percentBps, basis)
      : [];
  const basketWarn =
    parsedItems && parsedItems.length > 0 && price !== null
      ? basketBelowTarget(parsedItems, price, basis)
      : false;

  const save = async () => {
    if (!editing) return;
    setFault(null);
    const title = editing.title.trim();
    if (title === '' || title.length > STOREFRONT_TITLE_MAX) return setError('title');
    const period = periodToUtc(editing.period);
    if (!period) return setError('period');
    const common = {
      ...(editing.id ? { id: editing.id } : {}),
      title,
      description: editing.description,
      ...(editing.imageId ? { imageId: editing.imageId } : {}),
      validFrom: period.from,
      validTo: period.to,
    };
    try {
      if (editing.kind === 'basket') {
        if (editing.items.length === 0) return setError('items');
        if (!parsedItems) return setError('quantity');
        if (price === null) return setError('price');
        setError(null);
        await kilo.saveOffer({
          ...common,
          kind: 'basket',
          items: parsedItems,
          priceTtcMicros: price,
        });
      } else {
        if (editing.productIds.length === 0) return setError('products');
        if (percentBps === null || percentBps < 1 || percentBps > PERCENT_MAX_BPS)
          return setError('percent');
        setError(null);
        await kilo.saveOffer({
          ...common,
          kind: 'percent',
          productIds: editing.productIds,
          percentBps,
        });
      }
      setSaved(t('storefront.offers.saved', { title }));
      setSavedKey((n) => n + 1);
      setEditing(null);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const retire = async () => {
    const o = retiring;
    setRetiring(null);
    if (!o) return;
    setFault(null);
    try {
      await kilo.retireOffer(o.id);
      setRetired(t('storefront.offers.retired', { title: o.title }));
      setRetiredKey((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const errText = (e: FormError) => (error === e ? t(`storefront.offers.err.${e}`) : undefined);
  const stateOf = (o: StorefrontOffer): 'removed' | 'scheduled' | 'ended' | 'live' =>
    o.removed
      ? 'removed'
      : o.validFrom > nowIso
        ? 'scheduled'
        : o.validTo <= nowIso
          ? 'ended'
          : 'live';
  const summary = (o: StorefrontOffer): string =>
    o.kind === 'basket'
      ? t('storefront.offers.summary.basket', {
          count: o.items.length,
          price: eur(o.priceTtcMicros),
        })
      : t('storefront.offers.summary.percent', {
          count: o.productIds.length,
          percent: bpsToInput(o.percentBps),
        });

  return (
    <Stack gap={4} data-testid="storefront-offers">
      <small className="caption">{t('storefront.offers.intro')}</small>
      <Provisional id="m8d7" />
      {fault && <Banner tone="danger" title={fault} />}
      <AiAvailability ai={ai} />
      <GenerateMissing ai={ai} />
      <Inline gap={3} justify="between">
        <Chip selected={showRemoved} onChange={setShowRemoved}>
          {t('storefront.offers.showRemoved')}
        </Chip>
        <Button variant="primary" icon="plus" onClick={() => open(blank())}>
          {t('storefront.offers.new')}
        </Button>
      </Inline>
      <ActionFeedback message={saved} triggerKey={savedKey} onDismiss={() => setSaved('')} />
      <ActionFeedback message={retired} triggerKey={retiredKey} onDismiss={() => setRetired('')} />

      {editing && (
        <Panel
          raised
          title={editing.id ? t('storefront.offers.editTitle') : t('storefront.offers.newTitle')}
          data-testid="offer-editor"
        >
          <Stack gap={4}>
            <SegmentedControl
              label={t('storefront.offers.kind')}
              value={editing.kind}
              options={[
                { value: 'basket', label: t('storefront.offers.kind.basket') },
                { value: 'percent', label: t('storefront.offers.kind.percent') },
              ]}
              onChange={(v) => !editing.id && patch({ kind: v as Kind })}
            />
            <TextField
              label={t('storefront.offers.title')}
              maxLength={STOREFRONT_TITLE_MAX}
              value={editing.title}
              error={errText('title')}
              hint={t('storefront.counter', {
                count: editing.title.length,
                max: STOREFRONT_TITLE_MAX,
              })}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <TextArea
              label={t('storefront.offers.description')}
              maxLength={STOREFRONT_DESCRIPTION_MAX}
              value={editing.description}
              onChange={(e) => patch({ description: e.target.value })}
            />

            {editing.kind === 'basket' ? (
              <Stack gap={3}>
                {errText('items') && <Banner tone="warning" title={errText('items')!} />}
                {editing.items.map((it, idx) => (
                  <Inline key={it.productId} gap={3} align="end">
                    <TextField
                      label={t(
                        unitOf(it.productId) === 'kg'
                          ? 'storefront.offers.qtyGrams'
                          : 'storefront.offers.qtyPieces',
                        { name: nameOf(it.productId) },
                      )}
                      inputMode="numeric"
                      value={it.qty}
                      error={
                        error === 'quantity' && parseWhole(it.qty) === null
                          ? t('storefront.offers.err.quantity')
                          : undefined
                      }
                      suffix={unitOf(it.productId) === 'kg' ? 'g' : t('unit.piece.other')}
                      onChange={(e) =>
                        patch({
                          items: editing.items.map((x, i) =>
                            i === idx ? { ...x, qty: e.target.value } : x,
                          ),
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      icon="x"
                      aria-label={t('storefront.offers.removeItem', { name: nameOf(it.productId) })}
                      onClick={() => patch({ items: editing.items.filter((_, i) => i !== idx) })}
                    >
                      {t('storefront.offers.removeShort')}
                    </Button>
                  </Inline>
                ))}
                <Inline gap={3} align="end">
                  <Select
                    label={t('storefront.offers.addProduct')}
                    value={pickProduct}
                    options={[
                      { value: '', label: t('storefront.banners.choose') },
                      ...products
                        .filter((p) => !editing.items.some((i) => i.productId === p.productId))
                        .map((p) => ({ value: p.productId, label: p.name })),
                    ]}
                    onChange={(e) => setPickProduct(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    icon="plus"
                    disabled={pickProduct === ''}
                    onClick={() => {
                      patch({ items: [...editing.items, { productId: pickProduct, qty: '' }] });
                      setPickProduct('');
                    }}
                  >
                    {t('storefront.offers.add')}
                  </Button>
                </Inline>
                <TextField
                  label={t('storefront.offers.price')}
                  inputMode="decimal"
                  suffix="€"
                  value={editing.price}
                  error={errText('price')}
                  onChange={(e) => patch({ price: e.target.value })}
                />
                <KeyValueList
                  density="compact"
                  items={[
                    {
                      key: 'regular',
                      label: t('storefront.offers.regular'),
                      value:
                        regular === null ? t('storefront.offers.regularUnknown') : eur(regular),
                    },
                    {
                      key: 'saving',
                      label: t('storefront.offers.saving'),
                      value:
                        regular !== null && price !== null
                          ? t('storefront.offers.savingValue', {
                              percent: savingPercent(regular, price),
                            })
                          : '–',
                    },
                  ]}
                />
                {basketWarn && (
                  <Banner
                    tone="warning"
                    title={t('storefront.offers.marginWarn.title')}
                    data-testid="margin-warning"
                  >
                    {t('storefront.offers.marginWarn.basket')}
                  </Banner>
                )}
              </Stack>
            ) : (
              <Stack gap={3}>
                {errText('products') && <Banner tone="warning" title={errText('products')!} />}
                <Inline gap={2}>
                  {editing.productIds.map((id) => (
                    <Button
                      key={id}
                      variant="secondary"
                      icon="x"
                      aria-label={t('storefront.offers.removeItem', { name: nameOf(id) })}
                      onClick={() =>
                        patch({ productIds: editing.productIds.filter((x) => x !== id) })
                      }
                    >
                      {nameOf(id)}
                    </Button>
                  ))}
                </Inline>
                <Inline gap={3} align="end">
                  <Select
                    label={t('storefront.offers.addProduct')}
                    value={pickProduct}
                    options={[
                      { value: '', label: t('storefront.banners.choose') },
                      ...products
                        .filter((p) => !editing.productIds.includes(p.productId))
                        .map((p) => ({ value: p.productId, label: p.name })),
                    ]}
                    onChange={(e) => setPickProduct(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    icon="plus"
                    disabled={pickProduct === ''}
                    onClick={() => {
                      patch({ productIds: [...editing.productIds, pickProduct] });
                      setPickProduct('');
                    }}
                  >
                    {t('storefront.offers.add')}
                  </Button>
                </Inline>
                <Inline gap={3} align="end">
                  <Select
                    label={t('storefront.offers.addCategory')}
                    value={pickCategory}
                    options={[
                      { value: '', label: t('storefront.banners.choose') },
                      ...categories.map((c) => ({
                        value: c,
                        label: c || t('storefront.products.noCategory'),
                      })),
                    ]}
                    onChange={(e) => setPickCategory(e.target.value)}
                  />
                  <Button
                    variant="secondary"
                    icon="plus"
                    disabled={pickCategory === ''}
                    onClick={() => {
                      const ids = products
                        .filter((p) => p.category === pickCategory)
                        .map((p) => p.productId);
                      patch({ productIds: [...new Set([...editing.productIds, ...ids])] });
                      setPickCategory('');
                    }}
                  >
                    {t('storefront.offers.addShelf')}
                  </Button>
                </Inline>
                <TextField
                  label={t('storefront.offers.percent')}
                  inputMode="decimal"
                  suffix="%"
                  value={editing.percent}
                  error={errText('percent')}
                  onChange={(e) => patch({ percent: e.target.value })}
                />
                {warnNames.length > 0 && (
                  <Banner
                    tone="warning"
                    title={t('storefront.offers.marginWarn.title')}
                    data-testid="margin-warning"
                  >
                    {t('storefront.offers.marginWarn.percent', { names: warnNames.join(', ') })}
                  </Banner>
                )}
              </Stack>
            )}

            <PeriodFields
              value={editing.period}
              error={errText('period')}
              onChange={(period) => patch({ period })}
            />
            <ImagePicker
              label={t('storefront.image.choose')}
              alt={editing.title}
              imageId={editing.imageId}
              src={imageSrc(editing.imageId)}
              generatedSrc={imageSrc(editing.id ? generatedImages?.[editing.id] : undefined)}
              base={base}
              token={token}
              ratio="wide"
              onChange={(imageId) => patch({ imageId })}
            />
            <Inline gap={3} justify="end">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                {t('common.cancel')}
              </Button>
              <Button variant="primary" icon="check" onClick={() => void save()}>
                {t('storefront.offers.save')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      )}

      {list.length === 0 ? (
        <EmptyState icon="tag" title={t('storefront.offers.empty.title')}>
          {t('storefront.offers.empty.body')}
        </EmptyState>
      ) : (
        <DataTable
          caption={t('storefront.offers.caption')}
          columns={[
            { key: 'title', label: t('storefront.offers.col.title') },
            { key: 'kind', label: t('storefront.offers.col.kind') },
            { key: 'period', label: t('storefront.offers.col.period') },
            { key: 'state', label: t('storefront.offers.col.state') },
            { key: 'image', label: t('ai.column') },
            { key: 'actions', label: '' },
          ]}
          rows={list.map((o) => {
            const s = stateOf(o);
            const personal = o.imageId !== undefined;
            const generated = generatedImages?.[o.id] !== undefined;
            const job = jobOf(ai.status, 'offer', o.id);
            return {
              // Only a basket has a generated image.
              image:
                o.kind === 'basket' && !o.removed ? (
                  <ImageStatusCell
                    ai={ai}
                    target="offer"
                    id={o.id}
                    name={o.title}
                    status={imageStatusOf({
                      personal,
                      generated,
                      stale: stale?.offerIds.includes(o.id) === true,
                      job,
                    })}
                    job={job}
                    hasGenerated={generated}
                    eligible={!personal && s !== 'ended'}
                  />
                ) : null,
              title: o.title,
              kind: `${t(`storefront.offers.kind.${o.kind}`)} · ${summary(o)}`,
              period: `${frDateTime(o.validFrom)} – ${frDateTime(o.validTo)}`,
              state: (
                <Badge tone={s === 'live' ? 'leaf' : s === 'removed' ? 'danger' : 'neutral'}>
                  {t(`storefront.offers.state.${s}`)}
                </Badge>
              ),
              actions: o.removed ? null : (
                <Inline gap={2}>
                  <Button
                    variant="secondary"
                    icon="edit"
                    aria-label={t('storefront.offers.editOne', { title: o.title })}
                    onClick={() => open(draftOf(o))}
                  >
                    {t('storefront.products.editShort')}
                  </Button>
                  <Button
                    variant="danger"
                    aria-label={t('storefront.offers.retireOne', { title: o.title })}
                    onClick={() => setRetiring(o)}
                  >
                    {t('storefront.retire')}
                  </Button>
                </Inline>
              ),
            };
          })}
        />
      )}

      {retiring && (
        <Dialog
          title={t('storefront.offers.retireTitle', { title: retiring.title })}
          confirmLabel={t('storefront.retire')}
          danger
          onConfirm={() => void retire()}
          onCancel={() => setRetiring(null)}
        >
          {t('storefront.offers.retireBody')}
        </Dialog>
      )}
    </Stack>
  );
}
