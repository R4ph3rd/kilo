import {
  Banner,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Grid,
  Inline,
  LotTrace,
  Panel,
  SearchField,
  SegmentedControl,
  Select,
  Stack,
  StatCard,
  TextField,
  type DataTableRow,
} from '@kilo/design-system';
import type {
  Kilo,
  LotTrace as LotTraceData,
  RegisterFilter,
  RegisterRow,
  SaleTrace,
} from '@kilo/db';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { PrintView } from '../../app/print';
import { downloadText } from '../../lib/download';
import { errorMessage } from '../../lib/errors';
import { fmtQty, frDate, todayParis } from '../../lib/format';

type Unit = 'kg' | 'piece';
const ALL = () => t('register.filter.all');

interface Option {
  id: string;
  name: string;
}

interface RegisterData {
  products: Option[];
  suppliers: Option[];
}

function labelsOf(list: Option[]): string[] {
  const seen = new Map<string, number>();
  return list.map((o) => {
    const k = (seen.get(o.name) ?? 0) + 1;
    seen.set(o.name, k);
    return k === 1 ? o.name : `${o.name} (${k})`;
  });
}

async function readOptions(kilo: Kilo): Promise<RegisterData> {
  const s = await kilo.state();
  return {
    products: [...s.products.values()]
      .map((p) => ({ id: p.id, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    suppliers: [...s.suppliers.values()]
      .map((p) => ({ id: p.id, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  };
}

function tableRows(rows: RegisterRow[]): DataTableRow[] {
  return rows.map((r) => ({
    date: frDate(r.receivedAt),
    supplier: r.supplierName,
    note: r.deliveryNoteNumber ?? '',
    product: r.productName,
    lot: r.internalLot ? `${r.lotNumber} (${t('register.internal')})` : r.lotNumber,
    dlc: r.expiry ? `${r.expiryKind === 'none' ? '' : r.expiryKind + ' '}${frDate(r.expiry)}` : '',
    origin: r.origin ?? '',
    qty: fmtQty(r.quantity, r.saleUnit),
    id: r.lotId,
  }));
}

const columns = () => [
  { key: 'date', label: t('register.col.date') },
  { key: 'supplier', label: t('register.col.supplier') },
  { key: 'note', label: t('register.col.note') },
  { key: 'product', label: t('register.col.product') },
  { key: 'lot', label: t('register.col.lot') },
  { key: 'dlc', label: t('register.col.dlc') },
  { key: 'origin', label: t('register.col.origin') },
  { key: 'qty', label: t('register.col.qty'), num: true },
];

type RegisterRows = Awaited<ReturnType<Kilo['queries']['register']>>;

/** The paper: the rows as read when printing was asked for, then the browser print dialog. */
function RegisterSheet({ rows, onPrinted }: { rows: RegisterRows; onPrinted: () => void }) {
  // The dialog is asked for once per sheet, whatever the screen behind re-renders.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    window.print();
    onPrinted();
  }, [onPrinted]);
  return (
    <PrintView>
      <Stack gap={4}>
        <h1 className="display-lg">{t('register.print.title')}</h1>
        <small className="caption">
          {t('register.print.date', { date: frDate(todayParis()), count: rows.length })}
        </small>
        <DataTable columns={columns()} rows={tableRows(rows)} />
      </Stack>
    </PrintView>
  );
}

export function RegisterScreen() {
  const { kilo, reportError } = useServices();
  // The rows on paper, read again when printing is asked for.
  const [paper, setPaper] = useState<RegisterRows | null>(null);
  const [tab, setTab] = useState<'register' | 'upward'>('register');
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [lotText, setLotText] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lotId, setLotId] = useState<string | null>(null);

  const data = useKiloQuery(readOptions);
  const productLabels = labelsOf(data?.products ?? []);
  const supplierLabels = labelsOf(data?.suppliers ?? []);
  const filter: RegisterFilter = {};
  const pIdx = productLabels.indexOf(product);
  if (pIdx >= 0 && data) filter.productId = data.products[pIdx]!.id;
  const sIdx = supplierLabels.indexOf(supplier);
  if (sIdx >= 0 && data) filter.supplierId = data.suppliers[sIdx]!.id;
  if (lotText.trim()) filter.lotNumber = lotText.trim();
  if (from) filter.from = from;
  if (to) filter.to = to;

  const filtered = useKiloQuery((k) => k.queries.register(filter), [filter]);
  const trace = useKiloQuery(
    async (k) => (lotId ? await k.queries.traceLot(lotId) : null),
    [lotId],
  );

  if (!kilo || !data) return null;
  const rows = filtered ?? [];

  const print = async () => {
    try {
      setPaper(await kilo.queries.register(filter));
    } catch (e) {
      void reportError('print', errorMessage(e));
    }
  };

  const exportCsv = async () => {
    const csv = await kilo.exportRegisterCsv(filter);
    downloadText(`registre-${todayParis()}.csv`, csv);
  };

  const options = (all: string[]) => [ALL(), ...all];

  return (
    <Stack gap={4}>
      {paper && <RegisterSheet rows={paper} onPrinted={() => setPaper(null)} />}
      <SegmentedControl
        label={t('register.tabs')}
        options={[
          { value: 'register', label: t('register.tab.register') },
          { value: 'upward', label: t('register.tab.upward') },
        ]}
        value={tab}
        onChange={(v) => setTab(v === 'upward' ? 'upward' : 'register')}
      />
      {tab === 'upward' ? (
        <Upward kilo={kilo} products={data.products} labels={productLabels} />
      ) : (
        <>
          <Panel tone="sunken">
            <Grid min="size-ticket-w" gap={4}>
              <Select
                label={t('register.filter.product')}
                options={options(productLabels)}
                value={product || ALL()}
                onChange={(e) => setProduct(e.target.value === ALL() ? '' : e.target.value)}
              />
              <Select
                label={t('register.filter.supplier')}
                options={options(supplierLabels)}
                value={supplier || ALL()}
                onChange={(e) => setSupplier(e.target.value === ALL() ? '' : e.target.value)}
              />
              <Stack gap={1}>
                <small className="caption">{t('register.filter.lot')}</small>
                <SearchField
                  placeholder={t('register.filter.lot')}
                  value={lotText}
                  onChange={(e) => setLotText(e.target.value)}
                />
              </Stack>
              <TextField
                label={t('register.filter.from')}
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
              <TextField
                label={t('register.filter.to')}
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Grid>
          </Panel>
          <Inline justify="end">
            <Button variant="secondary" icon="download" onClick={() => void exportCsv()}>
              {t('register.export')}
            </Button>
            <Button variant="secondary" icon="printer" onClick={() => void print()}>
              {t('register.print')}
            </Button>
          </Inline>
          {rows.length === 0 ? (
            <EmptyState icon="list" title={t('empty.register.title')}>
              {t('empty.register.body')}
            </EmptyState>
          ) : (
            <DataTable
              caption={t('register.title', { count: rows.length })}
              columns={columns()}
              rows={tableRows(rows)}
              onRow={(r) => setLotId(String(r.id))}
              rowLabel={(r) =>
                t('register.row', { product: String(r.product), lot: String(r.lot) })
              }
            />
          )}
          {trace && <TracePanel kilo={kilo} trace={trace} onClose={() => setLotId(null)} />}
        </>
      )}
    </Stack>
  );
}

interface TraceEvent {
  type: 'reception' | 'fill' | 'sale' | 'loss';
  label: string;
  at: string;
  when: string;
  qty: string;
}

function eventsOf(trace: LotTraceData, unit: Unit): TraceEvent[] {
  const ev: TraceEvent[] = [
    {
      type: 'reception',
      label: t('register.trace.reception'),
      at: trace.lot.receivedAt,
      when: frDate(trace.lot.receivedAt),
      qty: fmtQty(trace.totals.received, unit),
    },
  ];
  for (const f of trace.fills)
    ev.push({
      type: 'fill',
      label: t('register.trace.fill', { code: f.containerCode }),
      at: f.fill.filledAt,
      when: frDate(f.fill.filledAt),
      qty: fmtQty(f.fill.quantityGrams, 'kg'),
    });
  for (const s of trace.sales)
    ev.push({
      type: 'sale',
      label: t('register.trace.sale'),
      at: s.at,
      when: frDate(s.at),
      qty: fmtQty(s.quantity, unit),
    });
  for (const l of trace.losses)
    ev.push({
      type: 'loss',
      label: l.reason
        ? t('register.trace.lossReason', { reason: l.reason })
        : t('register.trace.loss'),
      at: l.at,
      when: frDate(l.at),
      qty: fmtQty(l.quantity, unit),
    });
  for (const a of trace.adjustments)
    ev.push({
      type: a.quantity < 0 ? 'loss' : 'reception',
      label: t(`register.trace.adjust.${a.reason}`),
      at: a.at,
      when: frDate(a.at),
      qty: fmtQty(a.quantity, unit),
    });
  return ev.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

function TracePanel({
  kilo,
  trace,
  onClose,
}: {
  kilo: Kilo;
  trace: LotTraceData;
  onClose: () => void;
}) {
  const unit = useUnit(kilo, trace.lot.productId);
  const events = eventsOf(trace, unit);
  return (
    <Dialog
      info
      title={t('register.trace.title', { lot: trace.lot.lotNumber, product: trace.productName })}
      confirmLabel={t('register.trace.close')}
      closeLabel={t('register.trace.close')}
      onCancel={onClose}
    >
      <Stack gap={3} data-testid="lot-trace">
        <Grid min="size-tile-w" gap={4}>
          <StatCard
            label={t('register.trace.remaining')}
            value={fmtQty(trace.remaining, unit)}
            tone="leaf"
          />
          <StatCard label={t('register.trace.sold')} value={fmtQty(trace.totals.sold, unit)} />
          <StatCard
            label={t('register.trace.lost')}
            value={fmtQty(trace.totals.lost, unit)}
            tone="amber"
          />
        </Grid>
        <LotTrace
          lot={trace.lot.lotNumber}
          product={trace.productName}
          supplier={trace.supplierName}
          received={frDate(trace.lot.receivedAt)}
          events={events.map(({ type, label, when, qty }) => ({ type, label, when, qty }))}
          onExport={() =>
            void kilo
              .exportRegisterCsv({ lotNumber: trace.lot.lotNumber })
              .then((csv) => downloadText(`lot-${trace.lot.lotNumber}.csv`, csv))
          }
        />
        <Banner
          tone="info"
          title={
            trace.inBins.length === 0
              ? t('register.trace.noBins')
              : t('register.trace.bins', {
                  bins: trace.inBins
                    .map((b) => `${b.code} (${fmtQty(b.quantity, 'kg')})`)
                    .join(', '),
                })
          }
        />
      </Stack>
    </Dialog>
  );
}

/** Sale unit of a product (lot quantities are grams for kg products, milli-units for pieces). */
function useUnit(kilo: Kilo, productId: string): Unit {
  const unit = useKiloQuery(
    async () => (await kilo.state()).products.get(productId)?.saleUnit ?? 'kg',
    [productId],
  );
  return unit ?? 'kg';
}

function Upward({ kilo, products, labels }: { kilo: Kilo; products: Option[]; labels: string[] }) {
  const [product, setProduct] = useState('');
  const [day, setDay] = useState(todayParis());
  const [result, setResult] = useState<SaleTrace | null>(null);
  const [searched, setSearched] = useState(false);
  const run = async () => {
    const idx = labels.indexOf(product || labels[0] || '');
    const p = products[idx];
    if (!p) return;
    setResult(await kilo.queries.traceSale(p.id, day));
    setSearched(true);
  };
  const unit = useUnit(kilo, products[labels.indexOf(product || labels[0] || '')]?.id ?? '');
  return (
    <Stack gap={4}>
      <Panel tone="sunken">
        <Inline align="end" gap={4}>
          <Select
            label={t('register.upward.product')}
            options={labels}
            value={product || labels[0] || ''}
            onChange={(e) => {
              setProduct(e.target.value);
              setSearched(false);
            }}
          />
          <TextField
            label={t('register.upward.day')}
            type="date"
            value={day}
            onChange={(e) => {
              setDay(e.target.value);
              setSearched(false);
            }}
          />
          <Button variant="primary" icon="search" onClick={() => void run()}>
            {t('register.upward.search')}
          </Button>
        </Inline>
      </Panel>
      {searched && result && (
        <Stack gap={3}>
          {result.unallocatedQuantity > 0 && (
            <Banner
              tone="warning"
              title={t('register.upward.unallocated', {
                qty: fmtQty(result.unallocatedQuantity, unit),
              })}
            />
          )}
          {result.lots.length === 0 ? (
            <EmptyState icon="search" title={t('register.upward.none.title')}>
              {t('register.upward.none.body')}
            </EmptyState>
          ) : (
            <DataTable
              caption={t('register.upward.result')}
              columns={[
                { key: 'lot', label: t('register.col.lot') },
                { key: 'supplier', label: t('register.col.supplier') },
                { key: 'qty', label: t('register.upward.sold'), num: true },
                { key: 'lines', label: t('register.upward.lines'), num: true },
              ]}
              rows={result.lots.map((l) => ({
                lot: l.lotNumber,
                supplier: l.supplierName,
                qty: fmtQty(l.quantity, unit),
                lines: l.lines,
              }))}
            />
          )}
        </Stack>
      )}
    </Stack>
  );
}
