import {
  Badge,
  Banner,
  Button,
  DataTable,
  eurPrecise,
  Inline,
  Panel,
  ScanField,
  SegmentedControl,
  Select,
  Stack,
  StepIndicator,
  type DataTableRow,
} from '@kilo/design-system';
import type { DecodedScan, MatchResult, Product, SupplierProduct } from '@kilo/core';
import type { Kilo, ProductLookup, ScanResult } from '@kilo/db';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage, scanErrorMessage } from '../../lib/errors';
import { fmtQty, frDate, isoFromFr, microsToInput } from '../../lib/format';
import { useScanner } from '../../lib/useScanner';
import { onCameraScan } from './cameraScanBus';
import { LineEditor, type LineMatch } from './LineEditor';
import { NameSearch, type NameHit } from './NameSearch';
import {
  initFromLine,
  kindOf,
  packLabel,
  uniqueLabels,
  type DeliveryInfo,
  type LineConfirm,
  type LineInit,
  type ReceivingData,
} from './model';
import {
  SupplierReferenceForm,
  type ReferenceSuggestion,
  type ReferenceValues,
} from './SupplierReferenceForm';
import { ALLERGENS, ProductForm, type ProductDefaults, type ProductValues } from './ProductForm';

type PackOption = Extract<MatchResult, { step: 'choose-pack' }>['options'][number];

type Pending =
  | {
      kind: 'line';
      spId: string;
      product: string;
      packaging: string;
      match: LineMatch;
      init: LineInit;
      raw: string;
      n: number;
    }
  | { kind: 'choose'; options: PackOption[]; decoded: DecodedScan; raw: string }
  | {
      kind: 'other';
      /** Null when the product was picked by name: the reference then carries no code. */
      gtin: string | null;
      productId: string;
      sourceIds: string[];
      decoded: DecodedScan | null;
      raw: string;
    }
  | { kind: 'search'; gtin: string }
  | { kind: 'name' }
  | {
      kind: 'create';
      source: 'off' | 'new';
      decoded: DecodedScan | null;
      raw: string;
      gtin?: string;
      defaults: ProductDefaults;
      notice?: { tone: 'info' | 'warning'; title: string; body?: string };
    }
  | { kind: 'bin'; code: string; containerId: string | null }
  | { kind: 'rejected'; errors: string[] };

type LineIssues = { lot?: string; dlc?: string; other?: string };

export interface WorkspaceProps {
  kilo: Kilo;
  lookup: ProductLookup;
  info: DeliveryInfo;
  data: ReceivingData;
  onClose: () => void;
  onValidated: (counts: { lots: number; labels: number }) => void;
}

function initFromScan(
  decoded: DecodedScan | null,
  product: Product,
  sp: SupplierProduct,
  origin: string,
): LineInit {
  const prefilled: ('lot' | 'dlc')[] = [];
  if (decoded?.lot) prefilled.push('lot');
  if (decoded?.expiry) prefilled.push('dlc');
  return {
    packs: 1,
    lot: decoded?.lot ?? '',
    dlc: decoded?.expiry ? frDate(decoded.expiry.date) : '',
    kind: kindOf(decoded?.expiry?.kind, product.dlcKind),
    origin,
    price: microsToInput(sp.purchasePriceHtMicros),
    priceMicros: sp.purchasePriceHtMicros,
    prefilled,
    weightGrams: decoded?.netWeightGrams ?? null,
  };
}

function defaultsFor(decoded: DecodedScan | null, name = ''): ProductDefaults {
  return {
    name,
    category: t('receiving.product.category.default'),
    kind: 'packaged',
    saleUnit: decoded?.netWeightGrams ? 'kg' : 'piece',
    allergens: [],
    origin: '',
    packSize: decoded?.netWeightGrams ? String(decoded.netWeightGrams) : '',
    price: '',
  };
}

export function Workspace({ kilo, lookup, info, data, onClose, onValidated }: WorkspaceProps) {
  const { session } = useServices();
  const deliveryId = info.delivery.id;
  const supplierId = info.delivery.supplierId;
  const [pending, setPending] = useState<Pending | null>(null);
  const [scan, setScan] = useState<{ state: 'idle' | 'matched' | 'unknown'; message?: string }>({
    state: 'idle',
  });
  const [editing, setEditing] = useState<string[]>([]);
  const [issues, setIssues] = useState<Map<string, LineIssues>>(new Map());
  const [deliveryIssue, setDeliveryIssue] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const token = useRef(0);
  const scanInput = useRef<HTMLInputElement>(null);
  // Focus before the first paint so a scan typed right after the screen appears never splits
  // between the global scanner hook and the field.
  useLayoutEffect(() => {
    scanInput.current?.focus();
  }, []);

  const guard = useCallback(async (work: () => Promise<void>) => {
    try {
      setFault(null);
      await work();
    } catch (e) {
      setFault(errorMessage(e));
    }
  }, []);

  const onScan = useCallback(
    (raw: string) => {
      const mine = ++token.current;
      void guard(async () => {
        const result: ScanResult = await kilo.scan(deliveryId, raw);
        if (mine !== token.current) return;
        const s = await kilo.state();
        const m = result.match;
        const productOf = (spId: string) => {
          const sp = s.supplierProducts.get(spId);
          const product = sp ? s.products.get(sp.productId) : undefined;
          return sp && product ? { sp, product } : null;
        };
        const originOf = (p: Product) => s.lastOriginByProduct.get(p.id) ?? p.defaultOrigin ?? '';
        switch (m.step) {
          case 'alias': {
            const hit = productOf(m.supplierProductId);
            if (!hit) return;
            setScan({ state: 'matched', message: hit.product.name });
            setPending({
              kind: 'line',
              spId: hit.sp.id,
              product: hit.product.name,
              packaging: packLabel(hit.sp, hit.product),
              match: 'alias',
              init: initFromScan(result.decoded, hit.product, hit.sp, originOf(hit.product)),
              raw,
              n: mine,
            });
            return;
          }
          case 'choose-pack':
            setScan({ state: 'matched', message: t('receiving.scan.choosePack') });
            setPending({ kind: 'choose', options: m.options, decoded: result.decoded, raw });
            return;
          case 'gtin-other-supplier':
            setScan({ state: 'matched', message: t('receiving.scan.otherSupplier') });
            setPending({
              kind: 'other',
              gtin: m.gtin,
              productId: m.productId,
              sourceIds: m.sourceSupplierProductIds,
              decoded: result.decoded,
              raw,
            });
            return;
          case 'lookup': {
            setScan({ state: 'unknown', message: t('receiving.scan.unknown') });
            setPending({ kind: 'search', gtin: m.gtin });
            const found = await lookup.lookup(m.gtin);
            if (mine !== token.current) return;
            const base = defaultsFor(result.decoded);
            if (found.status === 'found') {
              const p = found.proposal;
              setPending({
                kind: 'create',
                source: 'off',
                decoded: result.decoded,
                raw,
                gtin: m.gtin,
                defaults: {
                  ...base,
                  name: p.brand ? `${p.name} (${p.brand})` : p.name,
                  category: p.categoryHint ?? base.category,
                  allergens: p.allergens.filter((a) => ALLERGENS.includes(a)),
                  origin: p.origin ?? '',
                },
                notice: {
                  tone: 'info',
                  title: t('receiving.off.found'),
                  body: t('receiving.off.foundBody'),
                },
              });
            } else {
              setPending({
                kind: 'create',
                source: 'new',
                decoded: result.decoded,
                raw,
                gtin: m.gtin,
                defaults: base,
                notice:
                  found.status === 'unavailable'
                    ? {
                        tone: 'warning',
                        title: t('receiving.off.unavailable'),
                        body: t('receiving.off.unavailableBody'),
                      }
                    : { tone: 'info', title: t('receiving.off.notFound') },
              });
            }
            return;
          }
          case 'create':
            setScan({ state: 'unknown', message: t('receiving.scan.unknown') });
            setPending({
              kind: 'create',
              source: 'new',
              decoded: result.decoded,
              raw,
              gtin: m.gtin,
              defaults: defaultsFor(result.decoded),
            });
            return;
          case 'bin': {
            const c = data.containers.find((x) => x.qrCode === m.binId || x.id === m.binId);
            setScan(
              c
                ? { state: 'matched', message: t('receiving.bin.found', { code: c.qrCode }) }
                : { state: 'unknown', message: t('receiving.bin.unknown', { code: m.binId }) },
            );
            setPending({ kind: 'bin', code: m.binId, containerId: c?.id ?? null });
            return;
          }
          case 'rejected':
            setScan({ state: 'unknown', message: t('receiving.scan.rejected') });
            setPending({ kind: 'rejected', errors: m.errors });
            return;
        }
      });
    },
    [kilo, deliveryId, lookup, data.containers, guard],
  );

  useScanner(onScan, true);
  // Phone shell: the camera scanner feeds the same handler as a HID scanner.
  useEffect(() => onCameraScan(onScan), [onScan]);

  // ---- line actions ----
  const confirmNew = (p: Extract<Pending, { kind: 'line' }>, v: LineConfirm) =>
    guard(async () => {
      const s = await kilo.state();
      const sp = s.supplierProducts.get(p.spId);
      const product = sp ? s.products.get(sp.productId) : undefined;
      if (!sp || !product) return;
      const expiry = isoFromFr(v.dlc) ?? '';
      await kilo.addLine(deliveryId, {
        supplierProductId: sp.id,
        packCount: v.packs,
        netWeightGrams:
          p.init.weightGrams && product.saleUnit === 'kg' ? p.init.weightGrams * v.packs : null,
        priceMicros: v.priceMicros,
        lotNumber: v.lot || null,
        expiry: expiry || null,
        expiryKind: expiry ? v.kind : null,
        origin: v.origin || null,
        // Found by name: no code was read, so no alias is ever recorded.
        scannedCode: p.raw || null,
      });
      setPending(null);
      setScan({ state: 'idle' });
    });

  const confirmEdit = (lineId: string, packsBefore: number, v: LineConfirm) =>
    guard(async () => {
      const expiry = isoFromFr(v.dlc) ?? '';
      await kilo.updateDraftLine(deliveryId, lineId, {
        packCount: v.packs,
        ...(v.packs !== packsBefore ? { netWeightGrams: null } : {}),
        priceMicros: v.priceMicros,
        lotNumber: v.lot || null,
        expiry: expiry || null,
        expiryKind: expiry ? v.kind : null,
        origin: v.origin || null,
      });
      setEditing((cur) => cur.filter((x) => x !== lineId));
      setIssues((cur) => {
        const next = new Map(cur);
        next.delete(lineId);
        return next;
      });
    });

  const choosePack = (p: Extract<Pending, { kind: 'choose' }>, spId: string) =>
    guard(async () => {
      const s = await kilo.state();
      const sp = s.supplierProducts.get(spId);
      const product = sp ? s.products.get(sp.productId) : undefined;
      if (!sp || !product) return;
      setPending({
        kind: 'line',
        spId,
        product: product.name,
        packaging: packLabel(sp, product),
        match: 'alias',
        init: initFromScan(
          p.decoded,
          product,
          sp,
          s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin ?? '',
        ),
        raw: p.raw,
        n: ++token.current,
      });
    });

  const suggestFor = (p: Extract<Pending, { kind: 'other' }>): ReferenceSuggestion => {
    const source = data.supplierProducts.get(p.sourceIds[0] ?? '');
    const unit = data.products.get(p.productId)?.saleUnit;
    const size = unit === 'kg' ? source?.packSizeGrams : source?.packSizeUnits;
    return {
      packSize: size ? String(unit === 'kg' ? size : size / 1000) : '',
      price: source ? microsToInput(source.purchasePriceHtMicros) : '',
      fromOther: source !== undefined,
    };
  };

  const confirmOther = (p: Extract<Pending, { kind: 'other' }>, v: ReferenceValues) =>
    guard(async () => {
      const s = await kilo.state();
      const product = s.products.get(p.productId);
      if (!product) return;
      // The receiver confirmed or edited the suggested pack size and price: they are not copied.
      const sp = await kilo.createSupplierProduct({
        supplierId,
        productId: product.id,
        gtin: p.gtin,
        packSizeGrams: product.saleUnit === 'kg' ? v.packSizeAmount : null,
        packSizeUnits: product.saleUnit === 'kg' ? null : v.packSizeAmount,
        purchasePriceHtMicros: v.priceMicros,
      });
      setPending({
        kind: 'line',
        spId: sp.id,
        product: product.name,
        packaging: packLabel(sp, product),
        match: 'gtin',
        init: initFromScan(
          p.decoded,
          product,
          sp,
          s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin ?? '',
        ),
        raw: p.raw,
        n: ++token.current,
      });
    });

  const submitProduct = (p: Extract<Pending, { kind: 'create' }>, v: ProductValues) =>
    guard(async () => {
      const product = await kilo.createProduct({
        name: v.name,
        category: v.category,
        kind: v.kind,
        saleUnit: v.saleUnit,
        vatBps: v.vatBps,
        allergens: v.allergens,
        defaultOrigin: v.origin || null,
      });
      const sp = await kilo.createSupplierProduct({
        supplierId,
        productId: product.id,
        gtin: p.gtin ?? null,
        packSizeGrams: v.saleUnit === 'kg' ? v.packSizeAmount : null,
        packSizeUnits: v.saleUnit === 'piece' ? v.packSizeAmount : null,
        purchasePriceHtMicros: v.priceMicros,
      });
      if (v.lowStockThreshold !== null)
        await kilo.saveLowStockThreshold(product.id, v.lowStockThreshold);
      setPending({
        kind: 'line',
        spId: sp.id,
        product: product.name,
        packaging: packLabel(sp, product),
        match: p.source === 'off' ? 'off' : 'new',
        init: initFromScan(p.decoded, product, sp, v.origin),
        raw: p.raw,
        n: ++token.current,
      });
    });

  const pickByName = (hit: NameHit) =>
    guard(async () => {
      const s = await kilo.state();
      const sp = hit.sp;
      if (!sp) {
        // Known from another supplier only: the reference is created after the receiver confirms
        // its pack size and price (suggested from the other supplier, never copied silently).
        const sourceIds = [...s.supplierProducts.values()]
          .filter((x) => x.productId === hit.product.id)
          .map((x) => x.id);
        setScan({ state: 'matched', message: hit.product.name });
        setPending({
          kind: 'other',
          gtin: null,
          productId: hit.product.id,
          sourceIds,
          decoded: null,
          raw: '',
        });
        return;
      }
      setScan({ state: 'matched', message: hit.product.name });
      setPending({
        kind: 'line',
        spId: sp.id,
        product: hit.product.name,
        packaging: packLabel(sp, hit.product),
        match: 'edit',
        init: initFromScan(
          null,
          hit.product,
          sp,
          s.lastOriginByProduct.get(hit.product.id) ?? hit.product.defaultOrigin ?? '',
        ),
        raw: '',
        n: ++token.current,
      });
    });

  const createByName = (name: string) => {
    setScan({ state: 'idle' });
    setPending({
      kind: 'create',
      source: 'new',
      decoded: null,
      raw: '',
      defaults: defaultsFor(null, name),
    });
  };

  const [pourLine, setPourLine] = useState('');
  const pour = (containerId: string, lineId: string) =>
    guard(async () => {
      await kilo.updateDraftLine(deliveryId, lineId, { toBin: true, binId: containerId });
      setPending(null);
      setScan({ state: 'idle' });
    });

  const validate = () => {
    setBusy(true);
    void guard(async () => {
      try {
        const res = await kilo.validateDelivery(deliveryId);
        if (res.ok) {
          onValidated({
            lots: res.events.filter((e) => e.type === 'lot.created').length,
            labels: res.events.filter((e) => e.type === 'label.queued').length,
          });
          return;
        }
        const next = new Map<string, LineIssues>();
        let general: string | null = null;
        for (const e of res.errors) {
          if (e.lineId === null) {
            general = t(`receiving.err.${e.code}`);
            continue;
          }
          const cur = next.get(e.lineId) ?? {};
          if (e.field === 'lotNumber') cur.lot = t('receiving.err.lot_required');
          else if (e.field === 'expiry' || e.field === 'expiryKind')
            cur.dlc = t(
              e.code === 'bad_expiry_date'
                ? 'receiving.err.bad_expiry_date'
                : 'receiving.err.expiry_required',
            );
          else cur.other = t(`receiving.err.${e.code}`);
          next.set(e.lineId, cur);
        }
        setIssues(next);
        setDeliveryIssue(general);
      } finally {
        setBusy(false);
      }
    });
  };

  // ---- derived view ----
  const lines = info.lines;
  const productOfLine = (spId: string) => {
    const sp = data.supplierProducts.get(spId);
    const product = sp ? data.products.get(sp.productId) : undefined;
    return sp && product ? { sp, product } : null;
  };
  const editorIds = new Set([...editing, ...issues.keys()]);
  const tableLines = lines.filter((l) => !editorIds.has(l.id));
  const bulkLines = lines.filter(
    (l) => productOfLine(l.supplierProductId)?.product.kind === 'bulk',
  );
  const step = lines.length === 0 ? 0 : issues.size > 0 || editing.length > 0 ? 1 : 2;

  const rows: DataTableRow[] = tableLines.map((l) => {
    const hit = productOfLine(l.supplierProductId);
    const unit = hit?.product.saleUnit ?? 'kg';
    const qty =
      unit === 'kg'
        ? (l.netWeightGrams ?? (hit?.sp.packSizeGrams ? hit.sp.packSizeGrams * l.packCount : null))
        : (l.netUnits ?? (hit?.sp.packSizeUnits ? hit.sp.packSizeUnits * l.packCount : null));
    const bin = l.binId ? data.containers.find((c) => c.id === l.binId) : undefined;
    return {
      product: hit?.product.name ?? '',
      packs: l.packCount,
      qty: qty === null ? '' : fmtQty(qty, unit),
      lot: l.lotNumber ?? '',
      dlc: l.expiry ? frDate(l.expiry) : '',
      price: eurPrecise(l.priceMicros),
      bin: bin ? <Badge tone="lilac">{bin.qrCode}</Badge> : '',
      actions: (
        <Button variant="secondary" icon="edit" onClick={() => setEditing((cur) => [...cur, l.id])}>
          {t('receiving.lines.edit')}
        </Button>
      ),
    };
  });

  const errorCount = issues.size;
  const container =
    pending?.kind === 'bin' && pending.containerId
      ? data.containers.find((c) => c.id === pending.containerId)
      : undefined;
  const bulkLabels = uniqueLabels(
    bulkLines.map(
      (l) =>
        `${productOfLine(l.supplierProductId)?.product.name ?? ''} — ${l.lotNumber ?? t('receiving.lines.noLot')}`,
    ),
  );
  const pourSelected = bulkLines.find((_, i) => bulkLabels[i] === pourLine) ?? bulkLines[0];

  return (
    <Stack gap={4}>
      <Inline justify="between" align="center">
        <Stack gap={1}>
          <h2 className="title">
            {t('receiving.work.title', {
              number: info.delivery.deliveryNoteNumber,
              supplier: info.supplierName,
            })}
          </h2>
          <small className="caption">{frDate(info.delivery.date)}</small>
        </Stack>
        <Button variant="secondary" icon="arrow-left" onClick={onClose}>
          {t('receiving.work.back')}
        </Button>
      </Inline>
      <StepIndicator
        steps={[t('receiving.step.scan'), t('receiving.step.check'), t('receiving.step.validate')]}
        current={step}
      />
      <ScanField
        inputRef={scanInput}
        state={scan.state}
        message={scan.message}
        labels={{
          idleTitle: t('receiving.scanfield.idleTitle'),
          idleHint: t('receiving.scanfield.idleHint'),
          matchedTitle: t('receiving.scanfield.matchedTitle'),
          unknownTitle: t('receiving.scanfield.unknownTitle'),
          unknownHint: t('receiving.scanfield.unknownHint'),
          inputLabel: t('receiving.scanfield.inputLabel'),
          placeholder: t('receiving.scanfield.placeholder'),
        }}
        onScan={(code) => code.trim().length > 0 && onScan(code.trim())}
      />
      {pending?.kind !== 'name' && pending?.kind !== 'rejected' && (
        <Inline justify="end">
          <Button variant="secondary" icon="search" onClick={() => setPending({ kind: 'name' })}>
            {t('receiving.search.open')}
          </Button>
        </Inline>
      )}
      {fault && (
        <Banner tone="danger" title={t('receiving.fault')}>
          {fault}
        </Banner>
      )}

      {pending?.kind === 'search' && <Banner tone="info" title={t('receiving.off.searching')} />}
      {pending?.kind === 'rejected' && (
        <Banner
          tone="warning"
          title={t('receiving.scan.rejectedTitle')}
          action={
            <Button icon="search" onClick={() => setPending({ kind: 'name' })}>
              {t('receiving.search.open')}
            </Button>
          }
        >
          {pending.errors.map(scanErrorMessage).join(' ')}
        </Banner>
      )}
      {pending?.kind === 'name' && (
        <NameSearch
          products={data.products}
          supplierProducts={data.supplierProducts}
          supplierId={supplierId}
          supplierName={info.supplierName}
          onPick={(h) => void pickByName(h)}
          onCreate={createByName}
          onClose={() => setPending(null)}
        />
      )}
      {pending?.kind === 'choose' && (
        <Panel raised>
          <Stack gap={3}>
            <b className="heading">{t('receiving.choosePack.title')}</b>
            <small className="caption">{t('receiving.choosePack.body')}</small>
            <SegmentedControl
              label={t('receiving.choosePack.title')}
              options={pending.options.map((o) => {
                const hit = productOfLine(o.id);
                return {
                  value: o.id,
                  label: hit ? `${hit.product.name} · ${packLabel(hit.sp, hit.product)}` : o.id,
                };
              })}
              value=""
              onChange={(id) => void choosePack(pending, id)}
            />
          </Stack>
        </Panel>
      )}
      {pending?.kind === 'other' && (
        <SupplierReferenceForm
          key={pending.productId}
          product={data.products.get(pending.productId)?.name ?? ''}
          supplier={info.supplierName}
          saleUnit={data.products.get(pending.productId)?.saleUnit ?? 'kg'}
          suggestion={suggestFor(pending)}
          onSubmit={(v) => void confirmOther(pending, v)}
          onCancel={() => {
            setPending(null);
            setScan({ state: 'idle' });
          }}
        />
      )}
      {pending?.kind === 'create' && (
        <ProductForm
          key={pending.raw || 'manual'}
          source={pending.source}
          defaults={pending.defaults}
          notice={pending.notice}
          showLowStock={session.user?.role === 'manager'}
          onSubmit={(v) => void submitProduct(pending, v)}
          onCancel={() => {
            setPending(null);
            setScan({ state: 'idle' });
          }}
        />
      )}
      {pending?.kind === 'line' && (
        <LineEditor
          key={pending.n}
          product={pending.product}
          packaging={pending.packaging}
          match={pending.match}
          init={pending.init}
          onConfirm={(v) => void confirmNew(pending, v)}
          onCancel={() => {
            setPending(null);
            setScan({ state: 'idle' });
          }}
        />
      )}
      {pending?.kind === 'bin' && (
        <Panel raised>
          <Stack gap={3}>
            <b className="heading">{t('receiving.bin.title', { code: pending.code })}</b>
            {!container && (
              <Banner tone="warning" title={t('receiving.bin.unknown', { code: pending.code })} />
            )}
            {container && bulkLines.length === 0 && (
              <Banner tone="info" title={t('receiving.bin.noLines')} />
            )}
            {container && bulkLines.length > 0 && (
              <>
                <Select
                  label={t('receiving.bin.pick')}
                  options={bulkLabels}
                  value={bulkLabels[bulkLines.indexOf(pourSelected!)] ?? ''}
                  onChange={(e) => setPourLine(e.target.value)}
                />
                <Inline justify="end">
                  <Button
                    variant="primary"
                    icon="box"
                    onClick={() => pourSelected && void pour(container.id, pourSelected.id)}
                  >
                    {t('receiving.bin.pour', { code: container.qrCode })}
                  </Button>
                </Inline>
              </>
            )}
          </Stack>
        </Panel>
      )}

      {errorCount > 0 && (
        <Banner tone="danger" title={t('receiving.validate.blocked', { count: errorCount })}>
          {t('receiving.validate.blockedBody')}
        </Banner>
      )}
      {deliveryIssue && <Banner tone="danger" title={deliveryIssue} />}

      {lines
        .filter((l) => editorIds.has(l.id))
        .map((l) => {
          const hit = productOfLine(l.supplierProductId);
          if (!hit) return null;
          const iss = issues.get(l.id);
          return (
            <Stack gap={2} key={l.id}>
              {iss?.other && <Banner tone="danger" title={iss.other} />}
              <LineEditor
                product={hit.product.name}
                packaging={packLabel(hit.sp, hit.product)}
                match="edit"
                init={initFromLine(l, hit.product)}
                errors={{ lot: iss?.lot, dlc: iss?.dlc }}
                confirmLabel={t('receiving.lines.save')}
                onConfirm={(v) => void confirmEdit(l.id, l.packCount, v)}
                onCancel={
                  issues.has(l.id)
                    ? undefined
                    : () => setEditing((cur) => cur.filter((x) => x !== l.id))
                }
              />
            </Stack>
          );
        })}

      <Stack gap={2}>
        <b className="heading">{t('receiving.lines.title', { count: lines.length })}</b>
        {tableLines.length > 0 ? (
          <DataTable
            caption={t('receiving.lines.title', { count: lines.length })}
            columns={[
              { key: 'product', label: t('receiving.lines.product') },
              { key: 'packs', label: t('receiving.lines.packs'), num: true },
              { key: 'qty', label: t('receiving.lines.qty'), num: true },
              { key: 'lot', label: t('receiving.lines.lot') },
              { key: 'dlc', label: t('receiving.lines.dlc') },
              { key: 'price', label: t('receiving.lines.price'), num: true },
              { key: 'bin', label: t('receiving.lines.bin') },
              { key: 'actions', label: '' },
            ]}
            rows={rows}
          />
        ) : (
          lines.length === 0 && <small className="caption">{t('receiving.lines.empty')}</small>
        )}
      </Stack>
      <Inline justify="end">
        <Button variant="pay" size="xl" icon="check" disabled={busy} onClick={validate}>
          {t('receiving.validate.button')}
        </Button>
      </Inline>
    </Stack>
  );
}
