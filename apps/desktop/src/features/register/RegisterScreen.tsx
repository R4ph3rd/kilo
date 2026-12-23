import {
  Banner,
  Button,
  DataTable,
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
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { useKiloQuery, useServices } from '../../app/services';
import { usePrint } from '../../app/print';
import { downloadText } from '../../lib/download';
import { fmtQty, frDate, todayParis } from '../../lib/format';

/** Same shape as the DS DataTable sort state (the type is not exported from the DS index yet). */
export interface RegisterSort {
  key: string;
  dir: 'asc' | 'desc';
}

const collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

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

const columns = (sortable = false) => [
  { key: 'date', label: t('register.col.date'), sortable },
  { key: 'supplier', label: t('register.col.supplier'), sortable },
  { key: 'note', label: t('register.col.note'), sortable },
  { key: 'product', label: t('register.col.product'), sortable },
  { key: 'lot', label: t('register.col.lot'), sortable },
  { key: 'dlc', label: t('register.col.dlc'), sortable },
  { key: 'origin', label: t('register.col.origin'), sortable },
  { key: 'qty', label: t('register.col.qty'), num: true, sortable },
];

type SortValue = string | number;

/** Underlying value of a column (ISO dates, grams or milli-units, raw text), never the formatted cell. */
function sortValue(r: RegisterRow, key: string): SortValue {
  switch (key) {
    case 'date':
      return r.receivedAt;
    case 'supplier':
      return r.supplierName;
    case 'note':
      return r.deliveryNoteNumber ?? '';
    case 'product':
      return r.productName;
    case 'lot':
      return r.lotNumber;
    case 'dlc':
      return r.expiry ?? '';
    case 'origin':
      return r.origin ?? '';
    default:
      return r.quantity;
  }
}

function compareValues(a: SortValue, b: SortValue): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}

/** Rows ordered by the sort state. Stable: ties keep the default (arrival) order. `null` is the default order. */
export function sortRegisterRows(rows: RegisterRow[], sort: RegisterSort | null): RegisterRow[] {
  if (!sort) return rows;
  const sign = sort.dir === 'asc' ? 1 : -1;
  return rows
    .map((r, i) => ({ r, i }))
    .sort((x, y) => {
      // Empty values go last in both directions.
      const a = sortValue(x.r, sort.key);
      const b = sortValue(y.r, sort.key);
      if (a === '' && b !== '') return 1;
      if (b === '' && a !== '') return -1;
      return sign * compareValues(a, b) || x.i - y.i;
    })
    .map((x) => x.r);
}

/** Group key of a row: by day for date columns (default order included), by value for low-cardinality columns, none otherwise. */
export function registerGroupKey(r: RegisterRow, sort: RegisterSort | null): string {
  switch (sort?.key ?? 'date') {
    case 'date':
      return frDate(r.receivedAt);
    case 'dlc':
      return r.expiry ? frDate(r.expiry) : '';
    case 'product':
      return r.productName;
    case 'supplier':
      return r.supplierName;
    case 'origin':
      return r.origin ?? '';
    default:
      return '';
  }
}

export function RegisterScreen() {
  const { kilo } = useServices();
  const { printing, setPrinting } = usePrint();
  const [tab, setTab] = useState<'register' | 'upward'>('register');
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [lotText, setLotText] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [lotId, setLotId] = useState<string | null>(null);
  const [sort, setSort] = useState<RegisterSort | null>(null);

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

  useEffect(() => {
    if (!printing) return;
    window.print();
    setPrinting(false);
  }, [printing, setPrinting]);

  if (!kilo || !data) return null;
  const rows = sortRegisterRows(filtered ?? [], sort);

  if (printing) {
    return (
      <Stack gap={4}>
        <h1 className="display-lg">{t('register.print.title')}</h1>
        <small className="caption">
          {t('register.print.date', { date: frDate(todayParis()), count: rows.length })}
        </small>
        <DataTable columns={columns()} rows={tableRows(rows)} />
      </Stack>
    );
  }

  const exportCsv = async () => {
    const csv = await kilo.exportRegisterCsv(filter);
    downloadText(`registre-${todayParis()}.csv`, csv);
  };

  const options = (all: string[]) => [ALL(), ...all];

  return (
    <Stack gap={4}>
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
            <Button variant="secondary" icon="printer" onClick={() => setPrinting(true)}>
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
              columns={columns(true)}
              rows={tableRows(rows)}
              sort={sort}
              onSortChange={setSort}
              groupBy={(_, i) => registerGroupKey(rows[i]!, sort)}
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
    <Stack gap={3} data-testid="lot-trace">
      <Grid columns={3} gap={4}>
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
                bins: trace.inBins.map((b) => `${b.code} (${fmtQty(b.quantity, 'kg')})`).join(', '),
              })
        }
      />
      <Inline justify="end">
        <Button variant="ghost" onClick={onClose}>
          {t('register.trace.close')}
        </Button>
      </Inline>
    </Stack>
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
