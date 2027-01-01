import {
  decodePinned,
  encodePinned,
  POS_PINNED_KEY,
  presetToDiscount,
  type DiscountSpec,
  type DraftLine,
  type TicketDraft,
  withOrderPrice,
} from '@kilo/core';
import {
  ActionFeedback,
  Banner,
  Button,
  CategoryTabs,
  Dialog,
  DiscountDialog,
  EmptyState,
  HeldTicketList,
  IconButton,
  Inline,
  Panel,
  Grid,
  ProductTile,
  SearchField,
  SegmentedControl,
  Stack,
  TicketPanel,
  eur,
  formatGrams,
  parseCents,
  type DiscountMode,
  type PaymentMethod,
} from '@kilo/design-system';
import { collectedOrderId, pendingWeigh, referencedOrderId, withoutOrder } from '../orders/model';
import { PickupPanel } from '../orders/PickupPanel';
import { useRecovered, useRecoveredLines } from '../../app/recovery';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAsideTarget } from '../../app/aside';
import { usePrint } from '../../app/print';
import { useKiloQuery, useKiloState, useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage } from '../../lib/errors';
import { fmtQty } from '../../lib/format';
import { useScanner } from '../../lib/useScanner';
import { withReceiptExtras } from '../compliance/receiptExtras';
import { TillLocked } from './TillLocked';
import { FreeAmountPanel } from './FreeAmountPanel';
import {
  activeCount,
  addLine,
  buildTicketDocument,
  cancelLine,
  discountPreview,
  emptyDraft,
  freezeGrid,
  layoutKind,
  orderUnitPrice,
  pinnedOf,
  previewDraft,
  type PrintedLabel,
  readPos,
  resolveScan,
  shownGrid,
  setLineDiscount,
  setTicketDiscount,
  stableOrder,
  type GridTile,
  type PosData,
} from './model';
import { missingMentions, storeProfile } from './receipt';
import { PaymentView } from './PaymentView';
import { findPrintedLabel } from './printedLabel';
import { Provisional } from '../Provisional';
import { ScaleSimulator } from './ScaleSimulator';
import { WeighPanel, type WeighAdd } from './WeighPanel';

const GRID_CHECK_MS = 5 * 60_000;
const ALL = '';
type Notice = { tone: 'info' | 'warning' | 'danger'; text: string } | null;
type DiscountStep = null | { scope: 'ticket' | number; mode: DiscountMode; value: string };

export function SaleScreen() {
  const { kilo, devices, drafts, session, reportError, tillLocked } = useServices();
  const recovered = useRecovered();
  const { recovered: recoveredLines, forget: forgetRecovered } = useRecoveredLines();
  const print = usePrint();
  const aside = useAsideTarget();
  const data = useKiloQuery(readPos);
  const isManager = session.user?.role === 'manager';

  const [draft, setDraft] = useState<TicketDraft>(emptyDraft);
  const [mode, setMode] = useState<'catalogue' | 'free'>('catalogue');
  const [category, setCategory] = useState(ALL);
  const [search, setSearch] = useState('');
  const [weighId, setWeighId] = useState<string | null>(null);
  const [outOfStock, setOutOfStock] = useState<{ name: string; run: () => void } | null>(null);
  const [paying, setPaying] = useState(false);
  const [printReceipt, setPrintReceipt] = useState(false);
  const pinWrites = useRef<Promise<void>>(Promise.resolve());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  // Confirmation of a user action (sale, hold, abandon): shown next to the controls, then gone.
  const [feedback, setFeedback] = useState<{ message: string; key: number } | null>(null);
  const confirmed = (message: string) => setFeedback((f) => ({ message, key: (f?.key ?? 0) + 1 }));
  const trialStore = useKiloQuery(async (k) => k.queries.isTrialStore()) ?? false;
  const presets = useKiloQuery(async (k) => k.queries.discountPresets());
  const bags = useKiloQuery(async (k) => k.queries.bagTares());
  const [pinEdit, setPinEdit] = useState(false);
  const [heldOpen, setHeldOpen] = useState(false);
  const [abandonOpen, setAbandonOpen] = useState(false);
  const [cancelHeld, setCancelHeld] = useState<string | null>(null);
  const [discount, setDiscount] = useState<DiscountStep>(null);
  const [tick, setTick] = useState(0);
  const held = useKiloQuery(async () => drafts.list(), [heldOpen, feedback?.key, tick]);

  const open = activeCount(draft) > 0 || draft.lines.length > 0 || draft.order !== undefined;
  const pending = pendingWeigh(draft);

  // The open ticket is persisted as it is built (K-POS-014). Writes run in order on a queue and
  // never sit on the render path, so adding a line is not slowed down by storage.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const enqueue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const next = queue.current.then(fn, fn);
    queue.current = next.catch(() => undefined);
    return next;
  }, []);
  const wasOpen = useRef(false);
  // Set while saving the open ticket fails: the cashier is told it is not protected.
  const [saveError, setSaveError] = useState<string | null>(null);
  // Navigating to another section unmounts this screen: on mount, the ticket persisted by the
  // previous mount is resumed (same id, same lines), so it stays open as before. Never blocks
  // the input path: the cashier can already add lines while the slot is being read.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (!recovered) return;
    let live = true;
    void drafts
      .loadOpen()
      .catch(() => null)
      .then((o) => {
        if (!live) return;
        if (o && (o.draft.lines.length > 0 || o.draft.order))
          setDraft((d) => (d.lines.length === 0 ? { ...o.draft, id: o.id } : d));
        setHydrated(true);
      });
    return () => {
      live = false;
    };
  }, [recovered, drafts]);
  useEffect(() => {
    if (!recovered || !hydrated) return;
    if (!open) {
      if (wasOpen.current) {
        wasOpen.current = false;
        void enqueue(() => drafts.clearOpen()).catch((e: unknown) => setSaveError(errorMessage(e)));
      }
      return;
    }
    wasOpen.current = true;
    // The ticket has its id from its first line (see `addLine`): a second change never looks
    // like another ticket while the first save is in flight.
    const snapshot = draft;
    void enqueue(async () => {
      // A new ticket never overwrites another persisted open ticket silently: that one is
      // recorded as abandoned (interrupted) first.
      const slot = await drafts.loadOpen();
      if (slot && slot.id !== snapshot.id) {
        if (slot.draft.lines.length > 0 && kilo) {
          await kilo.abandonTicket({ ...slot.draft, id: slot.id }, 'interrupted');
          forgetRecovered(slot.draft.recoveredFrom);
        }
        // An id-less draft would otherwise inherit the id of the ticket in the slot.
        await drafts.clearOpen();
      }
      await drafts.saveOpen(snapshot);
      setSaveError(null);
    }).catch((e: unknown) => setSaveError(errorMessage(e)));
  }, [draft, open, drafts, enqueue, recovered, hydrated, kilo, forgetRecovered]);

  // The order a ticket collects may stop being ready (cancelled, collected elsewhere), also
  // between an interruption and its recovery: its prices are then dropped, the ticket stays.
  // Not while a sale is being validated: that is when the order becomes collected.
  const orderId = referencedOrderId(draft);
  const { version } = useKiloState();
  useEffect(() => {
    if (!kilo || !orderId || busy) return;
    let live = true;
    void kilo.queries
      .order(orderId)
      .then((o) => {
        if (!live || o?.status === 'ready') return;
        setDraft((d) => (referencedOrderId(d) === orderId ? withoutOrder(d) : d));
        setNotice({
          tone: 'warning',
          text: t('orders.pickup.dropped', { number: o?.number ?? '' }),
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kilo, orderId, busy, version]);

  // Invariant 7: while a ticket is open the tile order is the one seen when it opened.
  const naturalIds = useMemo(() => (data?.items ?? []).map((i) => i.product.id), [data]);
  const [frozen, setFrozen] = useState<string[] | null>(null);
  if (open && frozen === null && data) setFrozen(naturalIds);
  if (!open && frozen !== null) setFrozen(null);
  const order = stableOrder(open ? frozen : null, naturalIds);

  // Same rule for the dynamic zone: a grid recomputed while a ticket is open is applied after it.
  // Invariant 8: out-of-stock tiles are removed from the live grid BEFORE it is frozen, so the grid
  // frozen at ticket open never brings back a product that ran out through synced events.
  const liveGrid = useMemo(() => {
    const stock = new Map((data?.items ?? []).map((i) => [i.product.id, i.stockState]));
    return (data?.grid?.tiles ?? []).filter((g) => stock.get(g.productId) !== 'out');
  }, [data]);
  const [frozenGrid, setFrozenGrid] = useState<GridTile[] | null>(null);
  const nextFrozenGrid = freezeGrid(frozenGrid, open && !!data, liveGrid);
  if (nextFrozenGrid !== frozenGrid) setFrozenGrid(nextFrozenGrid);
  const dynamicTiles = shownGrid(open ? nextFrozenGrid : null, liveGrid);

  // Register opening and nightly recompute (also when the app stays open past Paris midnight).
  // Never blocks the till: it is a plain event append, applied to the screen only with no ticket.
  useEffect(() => {
    if (!kilo || !recovered) return;
    let live = true;
    const check = (trigger: 'opening' | 'nightly') => {
      void kilo.queries
        .needsNightlyRecompute()
        .then((due) => (live && due ? kilo.recomputeGrid(trigger) : undefined))
        .catch(() => undefined);
    };
    check('opening');
    const timer = setInterval(() => check('nightly'), GRID_CHECK_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [kilo, recovered]);

  const byId = useMemo(() => new Map((data?.items ?? []).map((i) => [i.product.id, i])), [data]);
  // Print records of the scanned weighed labels, by EAN-13: the till charges the current price.
  const [printedLabels, setPrintedLabels] = useState<Record<string, PrintedLabel>>({});
  const preview = useMemo(
    () => (data ? previewDraft(draft, data, printedLabels) : { lines: [], totals: null }),
    [draft, data, printedLabels],
  );
  const total = preview.totals?.totalMicros ?? 0;
  // The next ticket number of the current business day (it advances after a Z), not the calendar day.
  const nextNumber = useKiloQuery((k) => k.queries.nextTicketNumber(), []);
  const pinnedIds = useMemo(() => (data ? pinnedOf(data) : []), [data]);

  const fail = useCallback((e: unknown) => {
    setNotice({ tone: 'danger', text: errorMessage(e) });
  }, []);

  const tryAdd = useCallback(
    (productId: string, run: (d: PosData) => void, opts?: { priceOnLabel?: boolean }) => {
      if (!data) return;
      const item = byId.get(productId);
      if (!item) return;
      // A price-embedded label carries the frozen price itself: no catalogue price is needed.
      if (!item.price && !opts?.priceOnLabel) {
        setNotice({ tone: 'warning', text: t('pos.err.noPrice', { name: item.product.name }) });
        return;
      }
      setNotice(null);
      if (item.stockState === 'out')
        setOutOfStock({ name: item.product.name, run: () => run(data) });
      else run(data);
    },
    [data, byId],
  );

  const pick = useCallback(
    (productId: string) => {
      tryAdd(productId, () => {
        const item = byId.get(productId);
        if (!item?.price) return;
        if (item.product.saleUnit === 'kg') {
          setWeighId(productId);
          setMode('catalogue');
        } else {
          setDraft((d) =>
            addLine(d, {
              kind: 'unit',
              productId,
              quantityMilli: 1000,
              snapshotId: item.price!.id,
            }),
          );
        }
      });
    },
    [tryAdd, byId],
  );

  const onScan = useCallback(
    async (raw: string) => {
      if (!data || !kilo || paying) return;
      const r = await resolveScan(
        raw,
        data,
        async (code) => (await kilo.queries.productByItemCode(code))?.id ?? null,
      );
      if (r.kind === 'unknown' || r.kind === 'ticket') {
        setNotice({ tone: 'warning', text: t('pos.err.unknownCode') });
        return;
      }
      if (r.kind === 'product') {
        pick(r.productId);
        return;
      }
      if (r.ean13) {
        const found = await findPrintedLabel(kilo, r.ean13, r.productId);
        if (found) setPrintedLabels((p) => ({ ...p, [r.ean13!]: found }));
      }
      tryAdd(
        r.productId,
        () => {
          const item = byId.get(r.productId);
          if (!item) return;
          const label: DraftLine =
            r.kind === 'label_price'
              ? {
                  kind: 'label_price',
                  productId: r.productId,
                  amountMicros: r.amountMicros,
                  ...(r.ean13 ? { ean13: r.ean13 } : {}),
                }
              : {
                  kind: 'label_weight',
                  productId: r.productId,
                  grams: r.grams,
                  ...(r.ean13 ? { ean13: r.ean13 } : {}),
                  ...(item.price ? { snapshotId: item.price.id } : {}),
                };
          // D12: the label of an ordered product still to weigh is its weighing.
          setDraft((d) => addLine(d, withOrderPrice(label, pendingWeigh(d))));
        },
        { priceOnLabel: r.kind === 'label_price' },
      );
    },
    [data, kilo, paying, pick, tryAdd, byId],
  );
  const dialogOpen = !!outOfStock || heldOpen || abandonOpen || !!cancelHeld || !!discount;
  useScanner((raw) => void onScan(raw), !dialogOpen && !paying);

  const addWeight = (w: WeighAdd) => {
    const item = weighId ? byId.get(weighId) : undefined;
    if (!item?.price) return;
    // Weighing a product of the order being collected: its frozen price applies (D3).
    const line: DraftLine = {
      kind: 'weight',
      productId: item.product.id,
      grossGrams: w.grossGrams,
      ...(w.manual ? { weightSource: 'manual' as const } : {}),
      snapshotId: item.price.id,
      ...(w.containerId ? { containerId: w.containerId } : {}),
      ...(w.tareGrams !== undefined ? { tareGrams: w.tareGrams } : {}),
    };
    setDraft((d) => addLine(d, withOrderPrice(line, pendingWeigh(d))));
    setWeighId(null);
  };

  const resetTicket = () => {
    setDraft(emptyDraft());
    setPaying(false);
    setWeighId(null);
  };

  // `received` is what the customer handed over: for cash it may exceed the amount due (the
  // change is recorded on the sale); card and cheque are always the exact amount due.
  const validate = async (method: PaymentMethod, received: number) => {
    if (!kilo || !data) return;
    if (pending.length > 0) {
      setPaying(false);
      setNotice({ tone: 'warning', text: t('orders.pickup.weighFirst') });
      return;
    }
    setBusy(true);
    try {
      const due = total - (draft.payments ?? []).reduce((a, p) => a + p.amountMicros, 0);
      const amount = method === 'cash' ? Math.max(received, due) : due;
      const payments = [...(draft.payments ?? []), { method, amountMicros: amount }];
      const { sale } = await kilo.completeSale({ ...draft, payments });
      forgetRecovered(draft.recoveredFrom);
      const names = new Map(data.items.map((i) => [i.product.id, i.product.name]));
      const change = sale.changeMicros ?? 0;
      const message =
        change > 0
          ? t('pos.sale.doneChange', {
              number: sale.ticketNumber ?? 0,
              total: eur(sale.totalMicros),
              received: eur(sale.payments.reduce((a, p) => a + p.amountMicros, 0)),
              change: eur(change),
            })
          : t('pos.sale.done', { number: sale.ticketNumber ?? 0, total: eur(sale.totalMicros) });
      resetTicket();
      setNotice(null);
      // After the sale, never before: the sale does not depend on the order (invariant 2).
      const orderId = collectedOrderId(draft);
      let orderProblem: string | null = null;
      if (orderId) {
        try {
          await kilo.collectOrder(orderId, sale.id);
        } catch (e) {
          orderProblem = t('orders.pickup.notCollected', { reason: errorMessage(e) });
        }
      } else if (draft.order) {
        orderProblem = t('orders.pickup.nothingSold', { number: draft.order.number });
      }
      if (orderProblem) setNotice({ tone: 'warning', text: orderProblem });
      if (payments.some((p) => p.method === 'cash')) {
        void kilo.openDrawer('sale').catch(() => undefined);
        void devices.drawer.open('sale').catch(() => undefined);
      }
      const profile = storeProfile(data?.settings ?? {});
      if (printReceipt && profile.name === '') {
        setNotice({ tone: 'danger', text: t('error.store_not_configured') });
        confirmed(message);
      } else if (printReceipt) {
        const doc = await withReceiptExtras(
          kilo,
          buildTicketDocument(sale, names, profile, (m) => t(`pos.method.${m}`)),
          sale.id,
        );
        if (devices.printer) {
          const r = await devices.printer.print(doc).catch(() => 'unavailable' as const);
          if (r === 'unavailable') {
            setNotice({ tone: 'warning', text: t('pos.print.unavailable') });
            void reportError('print', 'ticket printer unavailable');
          }
          confirmed(message);
        } else {
          print.printTicket(doc);
          // The receipt is asked for sale by sale.
          setPrintReceipt(false);
          confirmed(message);
        }
      } else confirmed(message);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const hold = async () => {
    await enqueue(() => drafts.hold(draft));
    resetTicket();
    confirmed(t('pos.hold.done'));
  };
  const resume = async (id: string) => {
    const d = await drafts.resume(id);
    if (d) {
      setDraft(d);
      setHeldOpen(false);
    }
  };
  const abandon = async () => {
    if (!kilo) return;
    try {
      await kilo.abandonTicket(draft, 'abandoned');
      forgetRecovered(draft.recoveredFrom);
      resetTicket();
      setAbandonOpen(false);
      confirmed(t('pos.abandon.done'));
    } catch (e) {
      setAbandonOpen(false);
      fail(e);
    }
  };
  // The abandon event is written before the held draft is removed: a crash in between keeps the
  // draft, and the abandon is idempotent per ticket id, so nothing is lost and nothing doubled.
  const dropHeld = async (id: string) => {
    setCancelHeld(null);
    if (!kilo) return;
    try {
      const h = (await drafts.list()).find((x) => x.id === id);
      if (!h) return;
      await kilo.abandonTicket(h.draft, 'held_cancelled');
      forgetRecovered(h.draft.recoveredFrom);
      await drafts.resume(id);
    } catch (e) {
      fail(e);
    }
    setTick((n) => n + 1);
  };

  // ---- discount ----
  const discountSpec = (step: NonNullable<DiscountStep>): DiscountSpec => {
    const cents = parseCents(step.value);
    return step.mode === 'percent'
      ? { type: 'percent', bps: cents }
      : { type: 'amount', amountMicros: cents * 10_000 };
  };
  const discountBase = (scope: 'ticket' | number): number =>
    scope === 'ticket'
      ? (preview.totals?.subtotalMicros ?? 0)
      : (preview.lines[scope]?.priced?.grossTotalMicros ?? 0);
  let discountView: { preview?: number; error?: string } = {};
  if (discount && discount.value !== '') {
    const r = discountPreview(discountBase(discount.scope), discountSpec(discount));
    discountView = r.ok ? { preview: r.micros } : { error: t(`pos.discount.err.${r.error}`) };
  }
  // One write at a time, each from the list as stored: a second tap made before the screen has
  // read the first one back must not drop it.
  const pinTile = (productId: string) => {
    if (!kilo) return;
    pinWrites.current = pinWrites.current.then(async () => {
      try {
        const stored = decodePinned((await kilo.queries.settings())[POS_PINNED_KEY]);
        const next = stored.includes(productId)
          ? stored.filter((x) => x !== productId)
          : [...stored, productId];
        await kilo.setSetting(POS_PINNED_KEY, encodePinned(next));
      } catch (e) {
        fail(e);
      }
    });
  };
  const applyDiscount = (chosen?: { id: string }) => {
    if (!discount) return;
    // A preset still in force carries its label onto the ticket (frozen with the sale).
    const preset = chosen ? presets?.find((p) => p.id === chosen.id) : undefined;
    const spec = preset ? presetToDiscount(preset) : discountSpec(discount);
    setDraft((d) =>
      discount.scope === 'ticket'
        ? setTicketDiscount(d, spec)
        : setLineDiscount(d, discount.scope, spec),
    );
    setDiscount(null);
  };

  // ---- rendering ----
  if (!kilo || !data) return null;
  const shown = order
    .map((id) => byId.get(id))
    .filter((i): i is NonNullable<typeof i> => !!i && !!i.price);
  const needle = fold(search.trim());
  const catalogue = shown.filter(
    (i) =>
      (category === ALL || i.product.category === category) &&
      (needle === '' || fold(i.product.name).includes(needle)),
  );
  const unpriced = data.items.length - data.items.filter((i) => i.price).length;
  const pinned = pinnedIds
    .map((id) => byId.get(id))
    .filter((i): i is NonNullable<typeof i> => !!i && !!i.price);
  const missing = missingMentions(storeProfile(data.settings ?? {}))
    .map((k) => t(`settings.store.field.${k}`))
    .join(', ');
  const weighItem = weighId ? byId.get(weighId) : undefined;

  // Invariant 8 for every source of stock change (events synced from another register too): the
  // live grid is filtered before freezing (see liveGrid). A product that runs out during an open
  // ticket keeps its frozen slot, greyed « Rupture », until the ticket ends (invariant 7).
  const dynamic = dynamicTiles
    .map((g) => ({ g, item: byId.get(g.productId) }))
    .filter((x): x is { g: GridTile; item: NonNullable<typeof x.item> } => !!x.item?.price);

  const tile = (i: (typeof shown)[number], isPinned: boolean, reason?: GridTile['reason']) => (
    <ProductTile
      key={reason ? `dyn-${i.product.id}` : i.product.id}
      name={i.product.name}
      price={i.price!.unitPriceMicros}
      unit={i.product.saleUnit === 'kg' ? 'kg' : t('pos.tile.piece')}
      category={
        i.product.kind === 'bulk' ? 'bulk' : i.product.kind === 'produce' ? 'produce' : 'dry'
      }
      stock={i.stockState}
      fluid
      {...(reason ? { reason } : {})}
      pinned={isPinned}
      selected={pinEdit && pinnedIds.includes(i.product.id)}
      data-testid={reason ? `dyn-${i.product.id}` : `tile-${i.product.id}`}
      onAdd={() => {
        if (pinEdit) pinTile(i.product.id);
        else pick(i.product.id);
      }}
    />
  );

  // Only lines of the recovered ticket, and only when the price they are pinned to is outdated.
  const priceChangedSinceRecovery = (l: DraftLine, lineId: string): boolean => {
    if (!recoveredLines || recoveredLines.recoveredFrom !== draft.recoveredFrom) return false;
    if (!recoveredLines.lineIds.includes(lineId)) return false;
    if (l.kind === 'free' || l.kind === 'label_price' || !l.snapshotId) return false;
    // An order line keeps its frozen price by rule: no « prix changé » mark.
    if (l.orderPrice) return false;
    const pinnedPrice = data.snapshotPrice[l.snapshotId];
    const current = byId.get(l.productId)?.price?.unitPriceMicros;
    return pinnedPrice !== undefined && current !== undefined && pinnedPrice !== current;
  };

  const panelLines = draft.lines.map((l, i) => {
    const p = preview.lines[i];
    const pl = p?.priced;
    const manual = l.kind === 'weight' && l.weightSource === 'manual';
    const markers = [
      ...(manual ? [t('pos.line.manualWeight')] : []),
      ...(p?.stockCheck ? [t('pos.line.stockCheck')] : []),
      ...(p?.labelOutdated ? [t('pos.line.labelOutdated')] : []),
      ...(priceChangedSinceRecovery(l, String(i)) ? [t('pos.line.priceChanged')] : []),
      ...(p?.orderPriced ? [t('orders.line.price')] : []),
      ...(p?.weightFromLabel ? [t('pos.line.weightFromLabel')] : []),
    ];
    let quantity: string | undefined;
    if (
      pl &&
      (l.kind === 'weight' ||
        l.kind === 'label_weight' ||
        (p.orderPriced && l.kind === 'label_price'))
    )
      quantity = `${formatGrams(pl.netGrams ?? 0)} kg`;
    else if (l.kind === 'unit') quantity = `×${fmtQty(l.quantityMilli, 'piece').split(' ')[0]}`;
    return {
      id: String(i),
      compact: true,
      name: p?.name ?? '',
      ...(quantity ? { quantity } : {}),
      total: pl?.totalMicros ?? 0,
      voided: p?.cancelled ?? false,
      ...(pl && pl.discountMicros > 0 ? { discount: pl.discountMicros } : {}),
      ...(markers.length > 0 ? { marker: markers.join(' · ') } : {}),
    };
  });

  const ticket = (
    <TicketPanel
      number={String(nextNumber ?? 1)}
      lines={panelLines}
      discount={preview.totals?.discountMicros ?? 0}
      onRemove={(index) => setDraft((d) => cancelLine(d, index))}
      onDiscountLine={(index) => setDiscount({ scope: index, mode: 'percent', value: '' })}
      lineLabels={{
        discount: t('pos.line.swipeDiscount'),
        remove: t('pos.line.swipeRemove'),
        hint: t('pos.line.swipeHint'),
      }}
      onHold={() => void hold()}
      onDiscount={() => setDiscount({ scope: 'ticket', mode: 'percent', value: '' })}
      onPay={() => {
        if (pending.length > 0) {
          setNotice({ tone: 'warning', text: t('orders.pickup.weighFirst') });
          return;
        }
        if (activeCount(draft) === 0 || !preview.totals) {
          setNotice({ tone: 'warning', text: t('pos.err.empty_ticket') });
          return;
        }
        setPaying(true);
      }}
      data-testid="ticket-panel"
    />
  );

  // The confirmation sits under the ticket, next to the buttons that triggered it: its reserved
  // line would otherwise open a gap between the banners above the catalogue.
  const ticketColumn = (
    <>
      {ticket}
      <ActionFeedback
        message={feedback?.message}
        triggerKey={feedback?.key}
        onDismiss={() => setFeedback(null)}
        data-testid="sale-feedback"
      />
    </>
  );

  // FISCAL: no unsigned sale. Without a signing key the till is closed (the manager can fix it).
  if (tillLocked) return <TillLocked />;

  return (
    <Stack gap={4}>
      {aside ? createPortal(ticketColumn, aside) : ticketColumn}
      {notice && <Banner tone={notice.tone} title={notice.text} />}
      {preview.lines.some((l) => l.labelOutdated) && <Provisional id="f11" compact />}
      {draft.lines.some((l) => l.kind === 'weight' && l.weightSource === 'manual') && (
        <Provisional id="m72" compact />
      )}
      {saveError && (
        <Banner tone="warning" title={t('pos.open.unprotected', { reason: saveError })} />
      )}
      {isManager && missing.length > 0 && (
        <Banner tone="warning" title={t('pos.mentions.missing', { list: missing })} />
      )}
      {paying ? (
        <PaymentView
          total={total}
          payments={draft.payments ?? []}
          print={printReceipt}
          busy={busy}
          onPrintChange={setPrintReceipt}
          onAddPartial={(p) => setDraft((d) => ({ ...d, payments: [...(d.payments ?? []), p] }))}
          onValidate={(m, a) => void validate(m, a)}
          onBack={() => {
            setDraft((d) => {
              const { payments: _drop, ...rest } = d;
              void _drop;
              return rest;
            });
            setPaying(false);
          }}
        />
      ) : (
        <>
          <Inline justify="between" align="center">
            <SegmentedControl
              label={t('pos.mode')}
              value={mode}
              onChange={(v) => setMode(v === 'free' ? 'free' : 'catalogue')}
              options={[
                { value: 'catalogue', label: t('pos.mode.catalogue'), icon: 'grid' },
                { value: 'free', label: t('pos.mode.free'), icon: 'edit' },
              ]}
            />
            <Inline>
              <Button variant="secondary" icon="pause" onClick={() => setHeldOpen(true)}>
                {t('pos.held.open', { count: held?.length ?? 0 })}
              </Button>
              <Button
                variant="ghost"
                icon="x"
                disabled={draft.lines.length === 0 && !draft.order}
                onClick={() => setAbandonOpen(true)}
              >
                {t('pos.abandon')}
              </Button>
            </Inline>
          </Inline>
          {draft.order && (
            <PickupPanel
              order={draft.order}
              pending={pending}
              onWeigh={(id) => {
                setMode('catalogue');
                pick(id);
              }}
              onSkip={(id) =>
                setDraft((d) =>
                  d.order ? { ...d, order: { ...d.order, skipped: [...d.order.skipped, id] } } : d,
                )
              }
            />
          )}
          {mode === 'free' ? (
            <FreeAmountPanel
              categories={data.categories}
              onAdd={(categoryId, amountMicros, vatBps) => {
                setDraft((d) => addLine(d, { kind: 'free', categoryId, amountMicros, vatBps }));
                setMode('catalogue');
              }}
            />
          ) : (
            <>
              {weighItem?.price && (
                <WeighPanel
                  key={weighItem.product.id}
                  name={weighItem.product.name}
                  pricePerKg={orderUnitPrice(
                    pending.find((w) => w.productId === weighItem.product.id)?.orderPrice
                      ?.unitPriceTtcMicros ?? weighItem.price.unitPriceMicros,
                    weighItem.price.unitPriceMicros,
                  )}
                  vatBps={weighItem.product.vatBps}
                  scale={devices.scale}
                  containers={data.containers}
                  onAdd={addWeight}
                  onClose={() => setWeighId(null)}
                  trial={trialStore}
                  {...(bags ? { bags } : {})}
                />
              )}
              <Panel title={t('pos.zone.dynamic')} tone="sunken" data-testid="dynamic-slot">
                {dynamic.length === 0 ? (
                  <small className="caption">{t('pos.zone.dynamic.empty')}</small>
                ) : (
                  <Grid min="size-tile-w" gap={3}>
                    {dynamic.map(({ g, item }) =>
                      tile(item, pinnedIds.includes(g.productId), g.reason),
                    )}
                  </Grid>
                )}
              </Panel>
              <Panel title={t('pos.zone.pinned')} tone="sunken" data-testid="pinned-zone">
                <Stack gap={3}>
                  {pinned.length === 0 ? (
                    <small className="caption">{t('pos.pin.empty')}</small>
                  ) : (
                    <Grid min="size-tile-w" gap={3}>
                      {pinned.map((i) => tile(i, true))}
                    </Grid>
                  )}
                </Stack>
              </Panel>
              <Panel data-testid={`catalogue-${layoutKind(data)}-labels`}>
                <Stack gap={3}>
                  <Inline justify="between" align="center" wrap={false}>
                    <h3 className="heading">{t('pos.zone.catalogue')}</h3>
                    {isManager && (
                      <IconButton
                        icon="pin-edit"
                        label={t('pos.pin.edit')}
                        variant={pinEdit ? 'primary' : 'ghost'}
                        aria-pressed={pinEdit}
                        data-testid="pin-edit"
                        onClick={() => setPinEdit((v) => !v)}
                      />
                    )}
                  </Inline>
                  <CategoryTabs
                    categories={[t('pos.category.all'), ...data.categories]}
                    active={category === ALL ? t('pos.category.all') : category}
                    onSelect={(c) => setCategory(c === t('pos.category.all') ? ALL : c)}
                  />
                  <SearchField
                    fullWidth
                    placeholder={t('pos.search')}
                    aria-label={t('pos.search')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {unpriced > 0 && (
                    <Banner tone="info" title={t('pos.unpriced', { count: unpriced })} />
                  )}
                  {catalogue.length === 0 ? (
                    <EmptyState icon="search" title={t('pos.catalogue.empty.title')}>
                      {t('pos.catalogue.empty.body')}
                    </EmptyState>
                  ) : (
                    <Grid min="size-tile-w" gap={3} data-testid="catalogue-grid">
                      {catalogue.map((i) => tile(i, pinnedIds.includes(i.product.id)))}
                    </Grid>
                  )}
                </Stack>
              </Panel>
            </>
          )}
          <ScaleSimulator scale={devices.scale} onChange={() => setTick((n) => n + 1)} />
        </>
      )}
      {outOfStock && (
        <Dialog
          title={t('pos.oos.title')}
          confirmLabel={t('pos.oos.confirm')}
          onCancel={() => setOutOfStock(null)}
          onConfirm={() => {
            const run = outOfStock.run;
            setOutOfStock(null);
            run();
          }}
        >
          {t('pos.oos.body', { name: outOfStock.name })}
        </Dialog>
      )}
      {abandonOpen && (
        <Dialog
          danger
          title={t('pos.abandon.title')}
          confirmLabel={t('pos.abandon.confirm')}
          onCancel={() => setAbandonOpen(false)}
          onConfirm={() => void abandon()}
        >
          {t('pos.abandon.body')}
        </Dialog>
      )}
      {heldOpen && (
        <Dialog
          title={t('pos.held.title')}
          info
          confirmLabel={t('pos.held.close')}
          closeLabel={t('pos.held.close')}
          onCancel={() => setHeldOpen(false)}
        >
          <HeldTicketList
            tickets={(held ?? []).map((h, i) => ({
              id: h.id,
              number: String(i + 1),
              lines: activeCount(h.draft),
              total: heldTotal(h.draft, data),
              heldAt: heldTime(h.heldAt),
            }))}
            resumeDisabled={draft.lines.length > 0 || draft.order !== undefined}
            onResume={(id) => void resume(id)}
            onCancelTicket={setCancelHeld}
          />
        </Dialog>
      )}
      {cancelHeld && (
        <Dialog
          danger
          title={t('pos.held.cancel.title')}
          confirmLabel={t('pos.held.cancel.confirm')}
          onCancel={() => setCancelHeld(null)}
          onConfirm={() => void dropHeld(cancelHeld)}
        >
          {t('pos.held.cancel.body')}
        </Dialog>
      )}
      {discount && (
        <DiscountDialog
          mode={discount.mode}
          value={discount.value}
          presets={(presets ?? []).map((p) => ({
            id: p.id,
            label: p.label,
            mode: p.mode,
            value: presetEntry(p.mode === 'percent' ? p.value : p.value / 10_000),
          }))}
          onModeChange={(m) => setDiscount((d) => d && { ...d, mode: m, value: '' })}
          onValueChange={(v) => setDiscount((d) => d && { ...d, value: v })}
          {...discountView}
          onConfirm={(p) => applyDiscount(p)}
          onCancel={() => setDiscount(null)}
        />
      )}
    </Stack>
  );
}

/** Numpad entry of an amount in whole cents (5000 gives « 50 », 1250 gives « 12,5 »). */
function presetEntry(cents: number): string {
  const whole = Math.floor(cents / 100);
  const frac = cents % 100;
  if (frac === 0) return String(whole);
  return `${whole},${String(frac).padStart(2, '0').replace(/0$/, '')}`;
}

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function heldTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
  });
}

function heldTotal(d: TicketDraft, data: PosData): number {
  return previewDraft(d, data).totals?.totalMicros ?? 0;
}
