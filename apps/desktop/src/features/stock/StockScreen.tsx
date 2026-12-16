import {
  BinCard,
  Banner,
  Button,
  DataTable,
  DlcBadge,
  Dialog,
  EmptyState,
  Grid,
  Inline,
  Panel,
  Select,
  Stack,
  TextField,
  type DataTableRow,
} from '@kilo/design-system';
import type { DlcAlert, Kilo, ProductStock } from '@kilo/db';
import { daysBetween, KiloError } from '@kilo/db';
import { useState } from 'react';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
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
  const products: StockProduct[] = stock.map((p) => {
    const lotDetails = p.lots.map((l) => ({ ...l, expiry: s.lots.get(l.lotId)?.expiry ?? null }));
    const dates = lotDetails.map((l) => l.expiry).filter((d): d is string => d !== null);
    const lowStockThreshold = s.products.get(p.productId)?.lowStockThreshold;
    return { ...p, lotDetails, lowStockThreshold, nearest: dates.length ? dates.sort()[0]! : null };
  });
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

export function StockScreen() {
  const { kilo, session } = useServices();
  const manager = session.user?.role === 'manager';
  const data = useKiloQuery(readStock);
  const [loss, setLoss] = useState<StockProduct | null>(null);
  const [threshold, setThreshold] = useState<StockProduct | null>(null);
  const [refill, setRefill] = useState<BinView | null>(null);
  if (!kilo || !data) return null;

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
        {data.products.length === 0 ? (
          <EmptyState icon="box" title={t('empty.stock.title')}>
            {t('empty.stock.body')}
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
            rows={data.products.map((p): DataTableRow => ({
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
                    <Button variant="secondary" icon="settings" onClick={() => setThreshold(p)}>
                      {t('product.lowStock')}
                    </Button>
                  )}
                  <Button variant="secondary" icon="trash" onClick={() => setLoss(p)}>
                    {t('stock.loss.open')}
                  </Button>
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
            {data.bins.map((b) =>
              b.filled ? (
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
                  labels={{
                    lot: t('stock.bincard.lot'),
                    dlc: t('stock.bincard.dlc'),
                    filledAt: t('stock.bincard.filledAt'),
                    lowStock: t('stock.bincard.lowStock'),
                    remaining: t('stock.bincard.remaining'),
                    refill: t('stock.bincard.refill'),
                    unitKg: t('unit.kg'),
                    unitPiece: t('unit.piece.one'),
                  }}
                  onRefill={() => setRefill(b)}
                />
              ) : (
                <Panel key={b.id} title={b.code} raised>
                  <Stack gap={3}>
                    <small className="caption">{t('stock.bins.emptyBin')}</small>
                    <Inline>
                      <Button variant="secondary" icon="scan" onClick={() => setRefill(b)}>
                        {t('stock.bins.fill')}
                      </Button>
                    </Inline>
                  </Stack>
                </Panel>
              ),
            )}
          </Grid>
        )}
      </Stack>

      {threshold && (
        <ThresholdDialog kilo={kilo} product={threshold} onClose={() => setThreshold(null)} />
      )}
      {loss && <LossDialog kilo={kilo} product={loss} onClose={() => setLoss(null)} />}
      {refill && (
        <RefillDialog kilo={kilo} bin={refill} lots={data.lots} onClose={() => setRefill(null)} />
      )}
    </Stack>
  );
}

function NewBin({ kilo }: { kilo: Kilo }) {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const create = async () => {
    try {
      setError(null);
      await kilo.createContainer({ code, label: label || null });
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
      </Stack>
    </Panel>
  );
}

function ThresholdDialog({
  kilo,
  product,
  onClose,
}: {
  kilo: Kilo;
  product: StockProduct;
  onClose: () => void;
}) {
  const [value, setValue] = useState(thresholdText(product.lowStockThreshold, product.saleUnit));
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const parsed = parseThreshold(value, product.saleUnit);
    if (parsed === undefined) return setError(t('receiving.product.err.lowStock'));
    try {
      await kilo.saveLowStockThreshold(product.productId, parsed);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('product.lowStock.title', { product: product.productName })}
      confirmLabel={t('product.lowStock.confirm')}
      onConfirm={() => void submit()}
      onCancel={onClose}
    >
      <Stack gap={3}>
        {error && <Banner tone="danger" title={error} />}
        <TextField
          label={t('product.lowStock')}
          hint={t('product.lowStock.hint')}
          suffix={t(product.saleUnit === 'kg' ? 'product.lowStock.kg' : 'product.lowStock.piece')}
          inputMode="numeric"
          value={value}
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
}: {
  kilo: Kilo;
  product: StockProduct;
  onClose: () => void;
}) {
  const labels = product.lotDetails.map(
    (l) => `${l.lotNumber} (${fmtQty(l.quantity, product.saleUnit)})`,
  );
  const [lot, setLot] = useState(labels[0] ?? '');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const chosen = product.lotDetails[labels.indexOf(lot)];
    const amount = parseMilli(qty);
    if (!chosen) return;
    if (amount === null) return setError(t('stock.loss.err.qty'));
    if (reason.trim() === '') return setError(t('stock.loss.err.reason'));
    try {
      await kilo.recordLoss({ lotId: chosen.lotId, qty: amount, reason: reason.trim() });
      onClose();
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
      onConfirm={() => void submit()}
      onCancel={onClose}
    >
      <Stack gap={3}>
        {error && <Banner tone="danger" title={error} />}
        <Select
          label={t('stock.loss.lot')}
          options={labels}
          value={lot}
          onChange={(e) => setLot(e.target.value)}
        />
        <TextField
          label={t(product.saleUnit === 'kg' ? 'stock.loss.qty.kg' : 'stock.loss.qty.piece')}
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
        <TextField
          label={t('stock.loss.reason')}
          value={reason}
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
}: {
  kilo: Kilo;
  bin: BinView;
  lots: { lotId: string; label: string }[];
  onClose: () => void;
}) {
  const labels = lots.map((l) => l.label);
  const [lot, setLot] = useState(labels[0] ?? '');
  const [qty, setQty] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const chosen = lots[labels.indexOf(lot)];
    const grams = parseMilli(qty);
    if (!chosen) return setError(t('stock.refill.err.lot'));
    if (grams === null) return setError(t('stock.loss.err.qty'));
    try {
      await kilo.fillContainer({ containerId: bin.id, lotId: chosen.lotId, qty: grams });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Dialog
      title={t('stock.refill.title', { code: bin.code })}
      confirmLabel={t('stock.refill.confirm')}
      onConfirm={() => void submit()}
      onCancel={onClose}
    >
      <Stack gap={3}>
        <small className="caption">{t('stock.refill.body')}</small>
        {error && <Banner tone="danger" title={error} />}
        {labels.length > 0 && (
          <Select
            label={t('stock.refill.lot')}
            options={labels}
            value={lot}
            onChange={(e) => setLot(e.target.value)}
          />
        )}
        <TextField
          label={t('stock.refill.qty')}
          inputMode="decimal"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
      </Stack>
    </Dialog>
  );
}
