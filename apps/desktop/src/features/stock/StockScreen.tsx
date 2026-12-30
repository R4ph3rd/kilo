import {
  ActionFeedback,
  BinCard,
  Banner,
  Button,
  Chip,
  DataTable,
  DlcBadge,
  Dialog,
  EmptyState,
  Grid,
  IconButton,
  Inline,
  Panel,
  SearchField,
  Select,
  Stack,
  TextField,
  type DataTableRow,
} from '@kilo/design-system';
import type { DlcAlert, Kilo, ProductStock } from '@kilo/db';
import { daysBetween, KiloError } from '@kilo/db';
import { useState } from 'react';
import { parseSubRoute } from '../../app/router';
import { ProductForm, type ProductValues } from '../receiving/ProductForm';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { useWriteLock } from '../../lib/useWriteLock';
import { errorMessage } from '../../lib/errors';
import {
  fmtQty,
  frDate,
  parseMilli,
  parseThreshold,
  thresholdText,
  todayParis,
} from '../../lib/format';

const ALERT_DAYS = 3;

interface StockLot {
  lotId: string;
  lotNumber: string;
  quantity: number;
  expiry: string | null;
}
interface StockProduct extends ProductStock {
  lowStockThreshold?: number;
  nearest: string | null;
  /** Below the low-stock threshold (the same rule as the register tiles). */
  low: boolean;
  lotDetails: StockLot[];
}
interface BinView {
  id: string;
  code: string;
  label: string | null;
  product: string;
  lot: string;
  dlc: string;
  filledAt: string;
  remainingGrams: number;
  capacityGrams: number;
  filled: boolean;
}
interface StockData {
  today: string;
  products: StockProduct[];
  alerts: DlcAlert[];
  bins: BinView[];
  /** Lots with stock, for the bin refill. */
  lots: { lotId: string; label: string }[];
}

async function readStock(kilo: Kilo): Promise<StockData> {
  const today = todayParis();
  const s = await kilo.state();
  const stock = await kilo.queries.stockByProduct();
  const alerts = await kilo.queries.dlcAlerts(today, ALERT_DAYS);
  const flags = await kilo.queries.stockFlags();
  const products: StockProduct[] = stock.map((p) => {
    const lotDetails = p.lots.map((l) => ({ ...l, expiry: s.lots.get(l.lotId)?.expiry ?? null }));
    const dates = lotDetails.map((l) => l.expiry).filter((d): d is string => d !== null);
    const lowStockThreshold = s.products.get(p.productId)?.lowStockThreshold;
    return {
      ...p,
      lotDetails,
      lowStockThreshold,
      low: flags[p.productId] === 'low',
      nearest: dates.length ? dates.sort()[0]! : null,
    };
  });
  // A product created without any delivery yet is listed at zero, so it shows up at once.
  for (const pr of s.products.values()) {
    if (products.some((p) => p.productId === pr.id)) continue;
    products.push({
      productId: pr.id,
      productName: pr.name,
      saleUnit: pr.saleUnit,
      quantity: 0,
      lots: [],
      lowStockThreshold: pr.lowStockThreshold,
      low: flags[pr.id] === 'low',
      nearest: null,
      lotDetails: [],
    });
  }
  products.sort((a, b) => a.productName.localeCompare(b.productName, 'fr'));
  const bins: BinView[] = [];
  for (const c of s.containers.values()) {
    const lot = c.currentLotId ? s.lots.get(c.currentLotId) : undefined;
    const trace = c.currentLotId ? await kilo.queries.traceLot(c.currentLotId) : null;
    const here = trace?.inBins.find((b) => b.containerId === c.container.id);
    const fill = c.currentFill;
    bins.push({
      id: c.container.id,
      code: c.container.qrCode,
      label: c.container.label ?? null,
      product: lot ? (s.products.get(lot.productId)?.name ?? '') : '',
      lot: lot?.lotNumber ?? '',
      dlc: lot?.expiry ? frDate(lot.expiry) : '—',
      filledAt: fill ? frDate(fill.filledAt) : '',
      remainingGrams: here?.quantity ?? 0,
      capacityGrams: Math.max(fill?.quantityGrams ?? 0, here?.quantity ?? 0),
      filled: lot !== undefined,
    });
  }
  const lots = products.flatMap((p) =>
    p.lotDetails.map((l) => ({
      lotId: l.lotId,
      label: `${p.productName} — ${l.lotNumber} (${fmtQty(l.quantity, p.saleUnit)})`,
    })),
  );
  return { today, products, alerts, bins, lots };
}

export function visibleProducts(
  products: StockProduct[],
  query: string,
  belowThreshold: boolean,
  byDlc: boolean,
): StockProduct[] {
  const q = query.trim().toLocaleLowerCase('fr');
  const list = products.filter(
    (p) =>
      (q === '' || p.productName.toLocaleLowerCase('fr').includes(q)) && (!belowThreshold || p.low),
  );
  if (!byDlc) return list;
  // Expired first (oldest), then the nearest dates, then products without a date.
  return [...list].sort((a, b) =>
    a.nearest === b.nearest
      ? 0
      : a.nearest === null
        ? 1
        : b.nearest === null
          ? -1
          : a.nearest < b.nearest
            ? -1
            : 1,
  );
}

export function StockScreen() {
  const { kilo, session } = useServices();
  const manager = session.user?.role === 'manager';
  const data = useKiloQuery(readStock);
  const [loss, setLoss] = useState<StockProduct | null>(null);
  const [settings, setSettings] = useState<StockProduct | null>(null);
  const [refill, setRefill] = useState<BinView | null>(null);
  const [query, setQuery] = useState('');
  const [below, setBelow] = useState(false);
  const [byDlc, setByDlc] = useState(false);
  const [creating, setCreating] = useState(() => parseSubRoute(window.location.hash) === 'new');
  const [createError, setCreateError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const lock = useWriteLock();
  const sheetBusy = lock.locked.has('product');
  if (!kilo || !data) return null;

  const create = async (v: ProductValues) => {
    try {
      setCreateError(null);
      await kilo.createProduct({
        name: v.name,
        category: v.category,
        kind: v.kind,
        saleUnit: v.saleUnit,
        vatBps: v.vatBps,
        allergens: v.allergens,
        defaultOrigin: v.origin || null,
      });
      setCreating(false);
      setFeedback(t('stock.new.done', { product: v.name }));
    } catch (e) {
      setCreateError(errorMessage(e));
    }
  };
  const shown = visibleProducts(data.products, query, below, byDlc);

  return (
    <Stack gap={6}>
      {data.alerts.length > 0 && (
        <Banner
          tone="warning"
          title={t('stock.alerts.title', { count: data.alerts.length, days: ALERT_DAYS })}
        >
          {data.alerts
            .map((a) =>
              t(a.daysLeft < 0 ? 'stock.alerts.item.past' : 'stock.alerts.item', {
                product: a.productName,
                lot: a.lotNumber,
                days: Math.abs(a.daysLeft),
              }),
            )
            .join(' · ')}
        </Banner>
      )}

      <Stack gap={2}>
        <h2 className="title">{t('stock.products.title')}</h2>
        <Inline align="center" justify="between" gap={3} data-testid="stock-toolbar">
          <Inline align="center" gap={3}>
            <SearchField
              placeholder={t('stock.search.placeholder')}
              aria-label={t('stock.search.placeholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Chip selected={below} onChange={setBelow}>
              {t('stock.filter.below')}
            </Chip>
            <Chip selected={byDlc} onChange={setByDlc}>
              {t('stock.filter.dlc')}
            </Chip>
          </Inline>
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              setFeedback(null);
              setCreating(true);
            }}
          >
            {t('stock.new.open')}
          </Button>
        </Inline>
        <ActionFeedback message={feedback ?? undefined} onDismiss={() => setFeedback(null)} />
        {creating && (
          <Stack gap={2}>
            {createError && <Banner tone="danger" title={createError} />}
            <ProductForm
              standalone
              source="new"
              showLowStock={manager}
              defaults={{
                name: '',
                category: t('receiving.product.category.default'),
                kind: 'packaged',
                saleUnit: 'piece',
                allergens: [],
                origin: '',
                packSize: '',
                price: '',
              }}
              busy={sheetBusy}
              onSubmit={(v) => lock.run('product', () => create(v))}
              onCancel={() => setCreating(false)}
            />
          </Stack>
        )}
        {data.products.length === 0 ? (
          <EmptyState icon="box" title={t('empty.stock.title')}>
            {t('empty.stock.body')}
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState icon="search" title={t('stock.filter.none')}>
            {t('stock.filter.noneBody')}
          </EmptyState>
        ) : (
          <DataTable
            caption={t('stock.products.title')}
            columns={[
              { key: 'product', label: t('stock.col.product') },
              { key: 'qty', label: t('stock.col.qty'), num: true },
              { key: 'lots', label: t('stock.col.lots'), num: true },
              { key: 'dlc', label: t('stock.col.dlc') },
              { key: 'actions', label: '' },
            ]}
            rows={shown.map((p): DataTableRow => ({
              product: p.productName,
              qty: fmtQty(p.quantity, p.saleUnit),
              lots: p.lots.length,
              dlc: p.nearest ? (
                <DlcBadge
                  days={daysBetween(data.today, p.nearest)}
                  date={frDate(p.nearest)}
                  threshold={ALERT_DAYS}
                />
              ) : (
                '—'
              ),
              actions: (
                <Inline>
                  {manager && (
                    <IconButton
                      icon="settings"
                      variant="secondary"
                      label={t('stock.settings.open', { product: p.productName })}
                      onClick={() => setSettings(p)}
                    />
                  )}
                  <IconButton
                    icon="trend-down"
                    variant="secondary"
                    label={t('stock.loss.openFor', { product: p.productName })}
                    disabled={p.lotDetails.length === 0}
                    onClick={() => setLoss(p)}
                  />
                </Inline>
              ),
            }))}
          />
        )}
      </Stack>

      <Stack gap={2}>
        <h2 className="title">{t('stock.bins.title')}</h2>
        <NewBin kilo={kilo} />
        {data.bins.length === 0 ? (
          <EmptyState icon="box" title={t('stock.bins.empty.title')}>
            {t('stock.bins.empty.body')}
          </EmptyState>
        ) : (
          <Grid min="size-ticket-w" gap={4}>
            {data.bins.map((b) => {
              const labels = {
                lot: t('stock.bincard.lot'),
                dlc: t('stock.bincard.dlc'),
                filledAt: t('stock.bincard.filledAt'),
                lowStock: t('stock.bincard.lowStock'),
                remaining: t('stock.bincard.remaining'),
                refill: t('stock.bincard.refill'),
                unitKg: t('unit.kg'),
                unitPiece: t('unit.piece.one'),
                empty: t('stock.bins.emptyBin'),
              };
              return b.filled ? (
                <BinCard
                  key={b.id}
                  code={b.code}
                  product={b.product}
                  lot={b.lot}
                  dlc={b.dlc}
                  filledAt={b.filledAt}
                  remaining={b.remainingGrams / 1000}
                  capacity={b.capacityGrams / 1000}
                  unit="kg"
                  labels={labels}
                  onRefill={() => setRefill(b)}
                />
              ) : (
                <BinCard
                  key={b.id}
                  code={b.code}
                  empty
                  labels={labels}
                  onRefill={() => setRefill(b)}
                />
              );
            })}
          </Grid>
        )}
      </Stack>

      {settings && (
        <ThresholdDialog
          kilo={kilo}
          product={settings}
          onClose={() => setSettings(null)}
          onDone={() => setFeedback(t('stock.settings.done', { product: settings.productName }))}
        />
      )}
      {loss && (
        <LossDialog
          kilo={kilo}
          product={loss}
          onClose={() => setLoss(null)}
          onDone={() => setFeedback(t('stock.loss.done', { product: loss.productName }))}
        />
      )}
      {refill && (
        <RefillDialog
          kilo={kilo}
          bin={refill}
          lots={data.lots}
          onClose={() => setRefill(null)}
          onDone={() => setFeedback(t('stock.refill.done', { code: refill.code }))}
        />
      )}
    </Stack>
  );
}

function NewBin({ kilo }: { kilo: Kilo }) {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const create = async () => {
    try {
      setError(null);
      await kilo.createContainer({ code, label: label || null });
      setDone(t('stock.bins.created', { code }));
      setCode('');
      setLabel('');
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Panel tone="sunken">
      <Stack gap={3}>
        {error && <Banner tone="danger" title={error} />}
        <Inline align="end" gap={4}>
          <TextField
            label={t('stock.bins.code')}
            hint={t('stock.bins.codeHint')}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <TextField
            label={t('stock.bins.label')}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <Button variant="secondary" icon="plus" onClick={() => void create()}>
            {t('stock.bins.create')}
          </Button>
        </Inline>
        <ActionFeedback message={done ?? undefined} onDismiss={() => setDone(null)} />
      </Stack>
    </Panel>
  );
}

function ThresholdDialog({
  kilo,
  product,
  onClose,
  onDone,
}: {
  kilo: Kilo;
  product: StockProduct;
  onClose: () => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(thresholdText(product.lowStockThreshold, product.saleUnit));
  const [error, setError] = useState<string | null>(null);
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;
  const submit = async () => {
    setError(null);
    const parsed = parseThreshold(value, product.saleUnit);
    if (parsed === undefined) return setError(t('receiving.product.err.lowStock'));
    try {
      await kilo.saveLowStockThreshold(product.productId, parsed);
      onClose();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('stock.settings.title', { product: product.productName })}
      confirmLabel={t('product.lowStock.confirm')}
      confirmDisabled={busy}
      cancelDisabled={busy}
      onConfirm={() => lock.run('save', submit)}
      // Not left while it is being written.
      onCancel={() => lock.ref.current.size === 0 && onClose()}
    >
      <Stack gap={3}>
        {error && <Banner tone="danger" title={error} />}
        <TextField
          label={t('product.lowStock')}
          hint={t('product.lowStock.hint')}
          suffix={t(product.saleUnit === 'kg' ? 'product.lowStock.kg' : 'product.lowStock.piece')}
          inputMode="numeric"
          value={value}
          disabled={busy}
          onChange={(e) => setValue(e.target.value)}
        />
      </Stack>
    </Dialog>
  );
}

function LossDialog({
  kilo,
  product,
  onClose,
  onDone,
}: {
  kilo: Kilo;
  product: StockProduct;
  onClose: () => void;
  onDone: () => void;
}) {
  const labels = product.lotDetails.map(
    (l) => `${l.lotNumber} (${fmtQty(l.quantity, product.saleUnit)})`,
  );
  const [lot, setLot] = useState(labels[0] ?? '');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;
  const submit = async () => {
    setError(null);
    const chosen = product.lotDetails[labels.indexOf(lot)];
    const amount = parseMilli(qty);
    if (!chosen) return;
    if (amount === null) return setError(t('stock.loss.err.qty'));
    if (reason.trim() === '') return setError(t('stock.loss.err.reason'));
    try {
      await kilo.recordLoss({ lotId: chosen.lotId, qty: amount, reason: reason.trim() });
      onClose();
      onDone();
    } catch (e) {
      setError(
        e instanceof KiloError && e.code === 'insufficient_stock'
          ? t('stock.loss.err.insufficient')
          : errorMessage(e),
      );
    }
  };
  return (
    <Dialog
      title={t('stock.loss.title', { product: product.productName })}
      confirmLabel={t('stock.loss.confirm')}
      danger
      confirmDisabled={busy}
      cancelDisabled={busy}
      onConfirm={() => lock.run('save', submit)}
      // Not left while it is being written.
      onCancel={() => lock.ref.current.size === 0 && onClose()}
    >
      <Stack gap={3}>
        {error && <Banner tone="danger" title={error} />}
        <Select
          label={t('stock.loss.lot')}
          options={labels}
          value={lot}
          disabled={busy}
          onChange={(e) => setLot(e.target.value)}
        />
        <TextField
          label={t(product.saleUnit === 'kg' ? 'stock.loss.qty.kg' : 'stock.loss.qty.piece')}
          inputMode="decimal"
          value={qty}
          disabled={busy}
          onChange={(e) => setQty(e.target.value)}
        />
        <TextField
          label={t('stock.loss.reason')}
          value={reason}
          disabled={busy}
          onChange={(e) => setReason(e.target.value)}
        />
      </Stack>
    </Dialog>
  );
}

function RefillDialog({
  kilo,
  bin,
  lots,
  onClose,
  onDone,
}: {
  kilo: Kilo;
  bin: BinView;
  lots: { lotId: string; label: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const labels = lots.map((l) => l.label);
  const [lot, setLot] = useState(labels[0] ?? '');
  const [qty, setQty] = useState('');
  const [error, setError] = useState<string | null>(null);
  const lock = useWriteLock();
  const busy = lock.locked.size > 0;
  const submit = async () => {
    setError(null);
    const chosen = lots[labels.indexOf(lot)];
    const grams = parseMilli(qty);
    if (!chosen) return setError(t('stock.refill.err.lot'));
    if (grams === null) return setError(t('stock.loss.err.qty'));
    try {
      await kilo.fillContainer({ containerId: bin.id, lotId: chosen.lotId, qty: grams });
      onClose();
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('stock.refill.title', { code: bin.code })}
      confirmLabel={t('stock.refill.confirm')}
      confirmDisabled={busy}
      cancelDisabled={busy}
      onConfirm={() => lock.run('save', submit)}
      // Not left while it is being written.
      onCancel={() => lock.ref.current.size === 0 && onClose()}
    >
      <Stack gap={3}>
        <small className="caption">{t('stock.refill.body')}</small>
        {error && <Banner tone="danger" title={error} />}
        {labels.length > 0 && (
          <Select
            label={t('stock.refill.lot')}
            options={labels}
            value={lot}
            disabled={busy}
            onChange={(e) => setLot(e.target.value)}
          />
        )}
        <TextField
          label={t('stock.refill.qty')}
          inputMode="decimal"
          value={qty}
          disabled={busy}
          onChange={(e) => setQty(e.target.value)}
        />
      </Stack>
    </Dialog>
  );
}
