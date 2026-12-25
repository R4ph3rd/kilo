import { STOREFRONT_DESCRIPTION_MAX, type StorefrontProduct } from '@kilo/core';
import type { StorefrontProductRow } from '@kilo/db';
import {
  ActionFeedback,
  Badge,
  Banner,
  Button,
  Chip,
  DataTable,
  EmptyState,
  Inline,
  Panel,
  PriceTag,
  SearchField,
  Select,
  Stack,
  TextArea,
  TextField,
  Toggle,
} from '@kilo/design-system';
import { useMemo, useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { normalizeText } from '../../lib/search';
import { AiAvailability, GenerateMissing, ImageStatusCell } from './AiImageControls';
import { useStorefrontData } from './data';
import { ImagePicker } from './ImagePicker';
import { illustrationOf } from './illustration';
import { imageStatusOf, jobOf } from './imageStatus';
import { useAiImages } from './useAiImages';

interface Draft {
  description: string;
  rank: string;
  featured: boolean;
  imageId: string | undefined;
  /** What the user did to the image in this editor session; untouched leaves it alone on save. */
  imageEdit: 'picked' | 'removed' | undefined;
}

const AVAILABILITY = {
  in_stock: { tone: 'leaf', icon: 'check' },
  low: { tone: 'amber', icon: 'alert' },
  out: { tone: 'danger', icon: 'x' },
} as const;

/** Unit word of the price: « kg » or « pièce ». */
const unitWord = (u: 'kg' | 'piece') => (u === 'kg' ? 'kg' : 'pièce');

function draftOf(row: StorefrontProductRow): Draft {
  const s = row.settings;
  return {
    description: s.description ?? '',
    rank: s.sortRank === undefined ? '' : String(s.sortRank),
    featured: s.featured === true,
    imageId: s.imageId,
    imageEdit: undefined,
  };
}

/** Gestion > Boutique en ligne > Produits: what is published, described and pictured online. */
export function ProductsTab() {
  const { kilo } = useServices();
  const { products, view, base, token, imageSrc } = useStorefrontData();
  const ai = useAiImages();
  const stale = useKiloQuery(async (k) => k.queries.staleGeneratedImages());
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [onlyPublished, setOnlyPublished] = useState(false);
  const [editing, setEditing] = useState<{ id: string; draft: Draft } | null>(null);
  const [rankError, setRankError] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [savedKey, setSavedKey] = useState(0);
  const [rowDone, setRowDone] = useState<{ id: string; message: string } | null>(null);
  const [bulkDone, setBulkDone] = useState('');
  const [bulkKey, setBulkKey] = useState(0);

  const online = useMemo(() => {
    const m = new Map<string, StorefrontProduct>();
    for (const p of view?.products ?? []) m.set(p.id, p);
    return m;
  }, [view]);

  const categories = useMemo(
    () => [...new Set((products ?? []).map((p) => p.category))].sort(),
    [products],
  );
  const shown = useMemo(() => {
    const needle = normalizeText(search);
    return (products ?? []).filter(
      (p) =>
        (category === '' || p.category === category) &&
        (!onlyPublished || p.settings.published) &&
        (needle === '' || normalizeText(p.name).includes(needle)),
    );
  }, [products, search, category, onlyPublished]);

  if (!kilo || !products) return null;

  const write = async (
    row: StorefrontProductRow,
    patch: Partial<StorefrontProductRow['settings']>,
  ) => {
    const s = row.settings;
    await kilo.saveProductOnline({
      productId: row.productId,
      published: s.published,
      ...(s.description !== undefined ? { description: s.description } : {}),
      ...(s.featured !== undefined ? { featured: s.featured } : {}),
      ...(s.sortRank !== undefined ? { sortRank: s.sortRank } : {}),
      ...patch,
    });
  };

  const publish = async (row: StorefrontProductRow, published: boolean) => {
    setFault(null);
    try {
      await write(row, { published });
      setRowDone({
        id: row.productId,
        message: t(published ? 'storefront.products.published' : 'storefront.products.unpublished'),
      });
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const publishShelf = async () => {
    setFault(null);
    try {
      const todo = shown.filter((p) => !p.settings.published);
      for (const row of todo) await write(row, { published: true });
      setBulkDone(t('storefront.products.bulkDone', { count: todo.length }));
      setBulkKey((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const open = (row: StorefrontProductRow) => {
    setSaved('');
    setRankError(false);
    setFault(null);
    setEditing({ id: row.productId, draft: draftOf(row) });
  };
  const patchDraft = (patch: Partial<Draft>) =>
    editing && setEditing({ ...editing, draft: { ...editing.draft, ...patch } });

  const save = async () => {
    if (!editing) return;
    const row = products.find((p) => p.productId === editing.id);
    if (!row) return;
    const d = editing.draft;
    const rank = d.rank.trim();
    if (rank !== '' && !/^-?\d{1,9}$/.test(rank)) return setRankError(true);
    setRankError(false);
    setFault(null);
    try {
      await kilo.saveProductOnline({
        productId: row.productId,
        published: row.settings.published,
        featured: d.featured,
        description: d.description,
        ...(d.imageEdit === 'picked' && d.imageId ? { imageId: d.imageId } : {}),
        ...(d.imageEdit === 'removed' ? { imageRemoved: true } : {}),
        ...(rank !== '' ? { sortRank: Number(rank) } : {}),
      });
      // The image is saved: the editor stays open with it untouched, so a later save
      // does not resend this edit over a newer phone photo.
      setEditing((cur) =>
        cur && cur.id === editing.id
          ? { ...cur, draft: { ...cur.draft, imageEdit: undefined } }
          : cur,
      );
      setSaved(t('storefront.products.saved', { name: row.name }));
      setSavedKey((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const editedRow = editing ? products.find((p) => p.productId === editing.id) : undefined;
  const count = shown.length;

  return (
    <Stack gap={4} data-testid="storefront-products">
      <small className="caption">{t('storefront.products.intro')}</small>
      {fault && <Banner tone="danger" title={fault} />}
      <AiAvailability ai={ai} />
      <GenerateMissing ai={ai} />
      <Panel tone="sunken">
        <Stack gap={3}>
          <Inline gap={3} align="end">
            <SearchField
              placeholder={t('storefront.products.search')}
              aria-label={t('storefront.products.search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select
              label={t('storefront.products.category')}
              value={category}
              options={[
                { value: '', label: t('storefront.products.allCategories') },
                ...categories.map((c) => ({
                  value: c,
                  label: c === '' ? t('storefront.products.noCategory') : c,
                })),
              ]}
              onChange={(e) => setCategory(e.target.value)}
            />
            <Chip selected={onlyPublished} onChange={setOnlyPublished}>
              {t('storefront.products.onlyPublished')}
            </Chip>
          </Inline>
          {category !== '' && (
            <Inline gap={3}>
              <Button
                variant="secondary"
                icon="check"
                disabled={shown.every((p) => p.settings.published)}
                onClick={() => void publishShelf()}
              >
                {t('storefront.products.publishShelf', { category })}
              </Button>
              <ActionFeedback
                message={bulkDone}
                triggerKey={bulkKey}
                onDismiss={() => setBulkDone('')}
              />
            </Inline>
          )}
        </Stack>
      </Panel>

      {editing && editedRow && (
        <Panel
          raised
          title={t('storefront.products.edit', { name: editedRow.name })}
          data-testid="product-editor"
        >
          <Stack gap={4}>
            <Toggle
              label={t('storefront.products.featured')}
              checked={editing.draft.featured}
              onChange={(v) => patchDraft({ featured: v })}
            />
            <TextField
              label={t('storefront.products.rank')}
              hint={t('storefront.products.rankHint')}
              inputMode="numeric"
              value={editing.draft.rank}
              error={rankError ? t('storefront.products.rankError') : undefined}
              onChange={(e) => {
                setRankError(false);
                patchDraft({ rank: e.target.value });
              }}
            />
            <TextArea
              label={t('storefront.products.description')}
              maxLength={STOREFRONT_DESCRIPTION_MAX}
              value={editing.draft.description}
              onChange={(e) => patchDraft({ description: e.target.value })}
            />
            <ImagePicker
              label={t('storefront.image.choose')}
              alt={editedRow.name}
              category={illustrationOf(editedRow.category)}
              imageId={editing.draft.imageId}
              src={imageSrc(editing.draft.imageId)}
              generatedSrc={imageSrc(editedRow.generated?.imageId)}
              base={base}
              token={token}
              onChange={(imageId) =>
                patchDraft({ imageId, imageEdit: imageId ? 'picked' : 'removed' })
              }
            />
            <Inline gap={3} justify="end">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                {t('storefront.close')}
              </Button>
              <Button variant="primary" icon="check" onClick={() => void save()}>
                {t('storefront.products.save')}
              </Button>
            </Inline>
            <ActionFeedback message={saved} triggerKey={savedKey} onDismiss={() => setSaved('')} />
          </Stack>
        </Panel>
      )}

      {shown.length === 0 ? (
        <EmptyState icon="box" title={t('storefront.products.empty.title')}>
          {t('storefront.products.empty.body')}
        </EmptyState>
      ) : (
        <DataTable
          caption={t('storefront.products.count', { count })}
          columns={[
            { key: 'name', label: t('storefront.products.col.name') },
            { key: 'online', label: t('storefront.products.col.online') },
            { key: 'price', label: t('storefront.products.col.price'), num: true },
            { key: 'stock', label: t('storefront.products.col.stock') },
            { key: 'image', label: t('ai.column') },
            { key: 'actions', label: '' },
          ]}
          rows={shown.map((row) => {
            const v = online.get(row.productId);
            const a = v ? AVAILABILITY[v.availability] : null;
            const personal = row.settings.imageId !== undefined;
            const job = jobOf(ai.status, 'product', row.productId);
            const imageStatus = imageStatusOf({
              personal,
              generated: row.image?.generated === true,
              stale: stale?.productIds.includes(row.productId) === true,
              job,
            });
            return {
              image: (
                <ImageStatusCell
                  ai={ai}
                  target="product"
                  id={row.productId}
                  name={row.name}
                  status={imageStatus}
                  job={job}
                  hasGenerated={row.generated !== undefined}
                  eligible={row.settings.published && !personal}
                />
              ),
              name: (
                <Stack gap={1}>
                  {row.name}
                  <small className="caption">
                    {row.category || t('storefront.products.noCategory')}
                  </small>
                </Stack>
              ),
              online: (
                <Stack gap={1}>
                  <Toggle
                    label={t('storefront.products.publishOne', { name: row.name })}
                    checked={row.settings.published}
                    onChange={(on) => void publish(row, on)}
                  />
                  {rowDone?.id === row.productId && (
                    <ActionFeedback message={rowDone.message} onDismiss={() => setRowDone(null)} />
                  )}
                </Stack>
              ),
              price: v ? (
                <PriceTag
                  price={v.priceTtcMicros}
                  {...(v.promo ? { promoPrice: v.promo.priceTtcMicros } : {})}
                  unit={unitWord(v.unit)}
                />
              ) : (
                <small className="caption">
                  {row.settings.published
                    ? t('storefront.products.noPrice')
                    : t('storefront.products.hidden')}
                </small>
              ),
              stock:
                v && a ? (
                  <Badge tone={a.tone} icon={a.icon}>
                    {t(`storefront.availability.${v.availability}`)}
                  </Badge>
                ) : null,
              actions: (
                <Button
                  variant="secondary"
                  icon="edit"
                  aria-label={t('storefront.products.editOne', { name: row.name })}
                  onClick={() => open(row)}
                >
                  {t('storefront.products.editShort')}
                </Button>
              ),
            };
          })}
        />
      )}
    </Stack>
  );
}
