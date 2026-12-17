import {
  STOREFRONT_TEXT_MAX,
  STOREFRONT_TITLE_MAX,
  type StorefrontBanner,
  type StorefrontLinkKind,
} from '@kilo/core';
import {
  ActionFeedback,
  Badge,
  Banner,
  Button,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  Inline,
  Panel,
  Select,
  Stack,
  TextField,
  Toggle,
} from '@kilo/design-system';
import { useState } from 'react';
import { useKiloQuery, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { frDateTime } from '../../lib/format';
import { useStorefrontData } from './data';
import { ImagePicker } from './ImagePicker';
import { defaultPeriod, PeriodFields, periodOf, periodToUtc, type PeriodDraft } from './period';

interface Draft {
  id: string | null;
  title: string;
  text: string;
  kind: StorefrontLinkKind;
  targetId: string;
  period: PeriodDraft;
  active: boolean;
  order: string;
  imageId: string | undefined;
}
type FormError = 'title' | 'period' | 'order' | 'target';

const blank = (): Draft => ({
  id: null,
  title: '',
  text: '',
  kind: 'none',
  targetId: '',
  period: defaultPeriod(),
  active: true,
  order: '0',
  imageId: undefined,
});

const draftOf = (b: StorefrontBanner): Draft => ({
  id: b.id,
  title: b.title,
  text: b.text,
  kind: b.link.kind,
  targetId: b.link.targetId ?? '',
  period: periodOf(b.startsAt, b.endsAt),
  active: b.active,
  order: String(b.order),
  imageId: b.imageId,
});

/** Gestion > Boutique en ligne > Bannières: the promo banners of the store home page. */
export function BannersTab() {
  const { kilo } = useServices();
  const { products, base, token, imageSrc } = useStorefrontData();
  const banners = useKiloQuery(async (k) => k.queries.storefrontBanners({ includeRemoved: true }));
  const offers = useKiloQuery(async (k) => k.queries.storefrontOffers());
  const [showRemoved, setShowRemoved] = useState(false);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState<FormError | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const [retiring, setRetiring] = useState<StorefrontBanner | null>(null);
  const [saved, setSaved] = useState('');
  const [savedKey, setSavedKey] = useState(0);
  const [retired, setRetired] = useState('');
  const [retiredKey, setRetiredKey] = useState(0);

  if (!kilo || !banners) return null;
  const categories = [...new Set((products ?? []).map((p) => p.category))].sort();
  const list = banners.filter((b) => showRemoved || !b.removed);
  const nowIso = new Date().toISOString();

  const patch = (p: Partial<Draft>) => editing && setEditing({ ...editing, ...p });
  const targets: { value: string; label: string }[] =
    editing?.kind === 'category'
      ? categories.map((c) => ({ value: c, label: c || t('storefront.products.noCategory') }))
      : editing?.kind === 'product'
        ? (products ?? []).map((p) => ({ value: p.productId, label: p.name }))
        : editing?.kind === 'offer'
          ? (offers ?? []).map((o) => ({ value: o.id, label: o.title }))
          : [];

  const linkLabel = (b: StorefrontBanner): string => {
    const { kind, targetId } = b.link;
    if (kind === 'none') return t('storefront.banners.link.none');
    const name =
      kind === 'product'
        ? products?.find((p) => p.productId === targetId)?.name
        : kind === 'offer'
          ? offers?.find((o) => o.id === targetId)?.title
          : targetId;
    return `${t(`storefront.banners.link.${kind}`)} : ${name ?? targetId ?? ''}`;
  };

  const stateOf = (b: StorefrontBanner): 'removed' | 'inactive' | 'scheduled' | 'ended' | 'live' =>
    b.removed
      ? 'removed'
      : !b.active
        ? 'inactive'
        : b.startsAt > nowIso
          ? 'scheduled'
          : b.endsAt <= nowIso
            ? 'ended'
            : 'live';

  const save = async () => {
    if (!editing) return;
    setFault(null);
    const title = editing.title.trim();
    if (title === '' || title.length > STOREFRONT_TITLE_MAX) return setError('title');
    const period = periodToUtc(editing.period);
    if (!period) return setError('period');
    if (!/^-?\d{1,6}$/.test(editing.order.trim())) return setError('order');
    if (editing.kind !== 'none' && editing.targetId === '') return setError('target');
    setError(null);
    try {
      await kilo.saveBanner({
        ...(editing.id ? { id: editing.id } : {}),
        title,
        text: editing.text,
        ...(editing.imageId ? { imageId: editing.imageId } : {}),
        link:
          editing.kind === 'none'
            ? { kind: 'none' }
            : { kind: editing.kind, targetId: editing.targetId },
        startsAt: period.from,
        endsAt: period.to,
        active: editing.active,
        order: Number(editing.order),
      });
      setSaved(t('storefront.banners.saved', { title }));
      setSavedKey((n) => n + 1);
      setEditing(null);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const retire = async () => {
    const b = retiring;
    setRetiring(null);
    if (!b) return;
    setFault(null);
    try {
      await kilo.retireBanner(b.id);
      setRetired(t('storefront.banners.retired', { title: b.title }));
      setRetiredKey((n) => n + 1);
    } catch (e) {
      setFault(errorMessage(e));
    }
  };

  const errText = (e: FormError) => (error === e ? t(`storefront.banners.err.${e}`) : undefined);

  return (
    <Stack gap={4} data-testid="storefront-banners">
      <small className="caption">{t('storefront.banners.intro')}</small>
      {fault && <Banner tone="danger" title={fault} />}
      <Inline gap={3} justify="between">
        <Chip selected={showRemoved} onChange={setShowRemoved}>
          {t('storefront.banners.showRemoved')}
        </Chip>
        <Button
          variant="primary"
          icon="plus"
          onClick={() => {
            setSaved('');
            setError(null);
            setEditing(blank());
          }}
        >
          {t('storefront.banners.new')}
        </Button>
      </Inline>
      <ActionFeedback message={saved} triggerKey={savedKey} onDismiss={() => setSaved('')} />
      <ActionFeedback message={retired} triggerKey={retiredKey} onDismiss={() => setRetired('')} />

      {editing && (
        <Panel
          raised
          title={editing.id ? t('storefront.banners.editTitle') : t('storefront.banners.newTitle')}
          data-testid="banner-editor"
        >
          <Stack gap={4}>
            <TextField
              label={t('storefront.banners.title')}
              maxLength={STOREFRONT_TITLE_MAX}
              value={editing.title}
              error={errText('title')}
              hint={t('storefront.counter', {
                count: editing.title.length,
                max: STOREFRONT_TITLE_MAX,
              })}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <TextField
              label={t('storefront.banners.text')}
              maxLength={STOREFRONT_TEXT_MAX}
              value={editing.text}
              hint={t('storefront.counter', {
                count: editing.text.length,
                max: STOREFRONT_TEXT_MAX,
              })}
              onChange={(e) => patch({ text: e.target.value })}
            />
            <Select
              label={t('storefront.banners.link')}
              value={editing.kind}
              options={(['none', 'category', 'product', 'offer'] as const).map((k) => ({
                value: k,
                label: t(`storefront.banners.link.${k}`),
              }))}
              onChange={(e) => patch({ kind: e.target.value as StorefrontLinkKind, targetId: '' })}
            />
            {editing.kind !== 'none' && (
              <Select
                label={t(`storefront.banners.target.${editing.kind}`)}
                value={editing.targetId}
                hint={errText('target')}
                options={[{ value: '', label: t('storefront.banners.choose') }, ...targets]}
                onChange={(e) => patch({ targetId: e.target.value })}
              />
            )}
            <PeriodFields
              value={editing.period}
              error={errText('period')}
              onChange={(period) => patch({ period })}
            />
            <TextField
              label={t('storefront.banners.order')}
              hint={t('storefront.banners.orderHint')}
              inputMode="numeric"
              value={editing.order}
              error={errText('order')}
              onChange={(e) => patch({ order: e.target.value })}
            />
            <Toggle
              label={t('storefront.banners.active')}
              checked={editing.active}
              onChange={(active) => patch({ active })}
            />
            <ImagePicker
              label={t('storefront.image.choose')}
              alt={editing.title}
              imageId={editing.imageId}
              src={imageSrc(editing.imageId)}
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
                {t('storefront.banners.save')}
              </Button>
            </Inline>
          </Stack>
        </Panel>
      )}

      {list.length === 0 ? (
        <EmptyState icon="tag" title={t('storefront.banners.empty.title')}>
          {t('storefront.banners.empty.body')}
        </EmptyState>
      ) : (
        <DataTable
          caption={t('storefront.banners.caption')}
          columns={[
            { key: 'title', label: t('storefront.banners.col.title') },
            { key: 'period', label: t('storefront.banners.col.period') },
            { key: 'link', label: t('storefront.banners.col.link') },
            { key: 'state', label: t('storefront.banners.col.state') },
            { key: 'actions', label: '' },
          ]}
          rows={list.map((b) => {
            const s = stateOf(b);
            return {
              title: b.title,
              period: `${frDateTime(b.startsAt)} – ${frDateTime(b.endsAt)}`,
              link: linkLabel(b),
              state: (
                <Badge tone={s === 'live' ? 'leaf' : s === 'removed' ? 'danger' : 'neutral'}>
                  {t(`storefront.banners.state.${s}`)}
                </Badge>
              ),
              actions: b.removed ? null : (
                <Inline gap={2}>
                  <Button
                    variant="secondary"
                    icon="edit"
                    aria-label={t('storefront.banners.editOne', { title: b.title })}
                    onClick={() => {
                      setSaved('');
                      setError(null);
                      setEditing(draftOf(b));
                    }}
                  >
                    {t('storefront.products.editShort')}
                  </Button>
                  <Button
                    variant="danger"
                    aria-label={t('storefront.banners.retireOne', { title: b.title })}
                    onClick={() => setRetiring(b)}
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
          title={t('storefront.banners.retireTitle', { title: retiring.title })}
          confirmLabel={t('storefront.retire')}
          danger
          onConfirm={() => void retire()}
          onCancel={() => setRetiring(null)}
        >
          {t('storefront.banners.retireBody')}
        </Dialog>
      )}
    </Stack>
  );
}
