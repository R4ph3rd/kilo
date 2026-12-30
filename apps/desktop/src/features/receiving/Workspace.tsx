import {
  ActionFeedback,
  Badge,
  Banner,
  Button,
  DataTable,
  Dialog,
  eurPrecise,
  Inline,
  Panel,
  ReceptionLineCard,
  ScanField,
  Select,
  Show,
  Stack,
  StepIndicator,
  Text,
  type DataTableRow,
} from '@kilo/design-system';
import { decodeScan } from '@kilo/core';
import type { DecodedScan, DeliveryLine, MatchResult, Product, SupplierProduct } from '@kilo/core';
import {
  KiloError,
  type Kilo,
  type ProductLookup,
  type ScanMissingField,
  type ScanResult,
} from '@kilo/db';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isMobileApp } from '../installer/MobileScan';
import { useServices } from '../../app/services';
import { t } from '../../i18n';
import { errorMessage, scanErrorMessage } from '../../lib/errors';
import { fmtQty, frDate, isoFromFr, microsToInput } from '../../lib/format';
import { signalScan } from '../../lib/scanFeedback';
import { useScanner } from '../../lib/useScanner';
import { DeliveryIssues } from '../issues/DeliveryIssues';
import { useWriteLock } from '../../lib/useWriteLock';
import { HeldCodes, type HeldCode } from './HeldCodes';
import {
  describeChanges,
  describeUnrecorded,
  type Unrecorded,
  type UnrecordedParts,
} from './unrecorded';
import { LineEditor, type LineDraft, type LineMatch, type ScanFill } from './LineEditor';
import { NameSearch, type NameHit } from './NameSearch';
import {
  initFromLine,
  isLinkable,
  isPriceReused,
  kindOf,
  netQuantity,
  packLabel,
  packQuantity,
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
import { ReceivingCamera } from './ReceivingCamera';
import { cardLabels } from './cardLabels';
import { correctCode, moveLines, type CorrectionTarget } from './correction';
import { ALLERGENS, ProductForm, type ProductDefaults, type ProductValues } from './ProductForm';

type PackOption = Extract<MatchResult, { step: 'choose-pack' }>['options'][number];

/** A known code that points to the wrong product: the next choice takes it over. */
interface Correction {
  raw: string;
  fromSpId: string;
  /** The open line to move, null when the scan is not a line yet. */
  lineId: string | null;
  decoded: DecodedScan | null;
  /** What was on screen, to come back to it when the correction is given up. */
  back: Pending | null;
}

/** A code read and not yet attached to a product: it follows the person until the line exists. */
interface CodeContext {
  raw: string;
  decoded: DecodedScan | null;
}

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
      priceReused?: boolean;
      /** Fields `scan` found missing. */
      missing?: ScanMissingField[];
      /** Why the match is only a suggestion. */
      suggestion?: string;
      rememberable?: boolean;
    }
  | {
      kind: 'choose';
      options: PackOption[];
      decoded: DecodedScan;
      raw: string;
      suggestion?: string;
    }
  | {
      kind: 'other';
      /** Null when the product was picked by name: the reference then has no scanned GTIN. */
      gtin: string | null;
      productId: string;
      sourceIds: string[];
      decoded: DecodedScan | null;
      raw: string;
      correction?: Correction;
    }
  | { kind: 'search'; gtin: string; decoded: DecodedScan; raw: string }
  | { kind: 'name'; code: CodeContext | null; back: Pending | null; correction?: Correction }
  | {
      kind: 'create';
      source: 'off' | 'new';
      decoded: DecodedScan | null;
      raw: string;
      gtin?: string;
      defaults: ProductDefaults;
      rememberable?: boolean;
      notice?: { tone: 'info' | 'warning'; title: string; body?: string };
      correction?: Correction;
    }
  | { kind: 'bin'; code: string; containerId: string | null }
  | { kind: 'rejected'; errors: string[]; raw: string; decoded: DecodedScan };

/** What the last scan did, for the camera overlay. */
interface Outcome {
  status: 'recognised' | 'unknown' | 'error';
  message: string;
  title?: string;
  raw: string;
  added?: boolean;
}

/** The last automatic add, as long as it can be taken back. */
interface LastAdd {
  product: string;
  detail: string;
  priceReused: boolean;
  lineId: string;
  /** A pack added to an existing line: what it was. Null: the line itself is new. */
  before: { packCount: number; netWeightGrams: number | null; netUnits: number | null } | null;
}

/** The scanned code carried by what is on screen, so that it is never dropped. */
function codeOf(p: Pending | null): CodeContext | null {
  if (!p) return null;
  if (p.kind === 'name') return p.code;
  if (p.kind === 'create' || p.kind === 'search' || p.kind === 'rejected' || p.kind === 'other') {
    return p.raw ? { raw: p.raw, decoded: p.decoded } : null;
  }
  return null;
}

function suggestionOf(m: MatchResult): string | undefined {
  if (m.step !== 'alias' && m.step !== 'choose-pack') return undefined;
  if (!m.requiresConfirmation) return undefined;
  if (m.via === 'weighed') return t('receiving.suggestion.weighed');
  if (m.via === 'supplier-code') return t('receiving.suggestion.supplierCode');
  return t('receiving.suggestion.other');
}

/** Overlay button that closes the camera to show what waits behind it. */
const REVEAL: Partial<Record<Pending['kind'], string>> = {
  create: 'receiving.camera.create',
  line: 'receiving.camera.complete',
  choose: 'receiving.camera.choose',
  other: 'receiving.camera.confirmReference',
  bin: 'receiving.camera.bin',
};

type LineIssues = { lot?: string; dlc?: string; other?: string };

/** Screens with something to confirm: a scan arriving then waits. */
const HOLDING = new Set<Pending['kind']>(['line', 'choose', 'other', 'search', 'name', 'create']);

/** Steps of `scan` that mean the code is already known here. */
const KNOWN_STEPS = new Set<MatchResult['step']>([
  'alias',
  'choose-pack',
  'gtin-other-supplier',
  'bin',
]);

/** Lock key of the one form open at a time: sheet, reference, name search, bin. */
const FORM = 'form';

/** Line editor holding a field: one per line being scanned, else the line id. */
const newEditor = (n: number) => `new-${n}`;
const EDITOR_ID = 'line-editor-';
const editorOf = (field: HTMLElement | null): string | null =>
  field?.closest(`[id^="${EDITOR_ID}"]`)?.id.slice(EDITOR_ID.length) ?? null;

const isNotOpen = (e: unknown): boolean => e instanceof KiloError && e.code === 'delivery_not_open';

interface NewLineInfo {
  product: string;
  unit: 'kg' | 'piece';
  init: LineInit;
}

interface Drafts {
  /** `line` is set for a recorded line being edited. */
  lines: Map<
    string,
    LineDraft & { line?: { product: string; unit: 'kg' | 'piece'; code: string | null } }
  >;
  product?: { name: string; changed: boolean };
  reference?: { changed: boolean };
}

export interface NotRemembered {
  code: string;
  product: string;
}

export interface WorkspaceProps {
  kilo: Kilo;
  lookup: ProductLookup;
  info: DeliveryInfo;
  data: ReceivingData;
  /** Ids of the lines added by a scan alone: removing them asks nothing. */
  autoAdded: Set<string>;
  /** A scan or a write was refused: the delivery had been validated on another device. */
  onRefused: (lost: Unrecorded) => void;
  /** The delivery was validated elsewhere: leave it, with what was on screen and not recorded. */
  onGone: (lost: Unrecorded) => void;
  onClose: () => void;
  /** A code read while the delivery was being validated. */
  onLateScan: (raw: string) => void;
  /** Codes scanned while something was waiting for a confirmation, oldest first. */
  held: HeldCode[];
  onHeld: (codes: HeldCode[]) => void;
  onValidated: (counts: { lots: number; labels: number; notRemembered: NotRemembered[] }) => void;
}

function initFromScan(
  decoded: DecodedScan | null,
  product: Product,
  sp: SupplierProduct,
  origin: string,
): LineInit {
  const prefilled: ('lot' | 'dlc')[] = [];
  const weight = product.saleUnit === 'kg' ? (decoded?.netWeightGrams ?? null) : null;
  if (decoded?.lot) prefilled.push('lot');
  if (decoded?.expiry) prefilled.push('dlc');
  return {
    packs: 1,
    lot: decoded?.lot ?? '',
    dlc: decoded?.expiry ? frDate(decoded.expiry.date) : '',
    kind: kindOf(decoded?.expiry?.kind, product.dlcKind),
    origin,
    price: sp.purchasePriceHtMicros ? microsToInput(sp.purchasePriceHtMicros) : '',
    priceMicros: sp.purchasePriceHtMicros,
    prefilled,
    weightGrams: weight,
    quantity: weight ?? packQuantity(sp, product),
    fromPackSize: weight === null,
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

export function Workspace({
  kilo,
  lookup,
  info,
  data,
  autoAdded,
  onRefused,
  onGone,
  onClose,
  onValidated,
  held,
  onHeld,
  onLateScan,
}: WorkspaceProps) {
  const { session } = useServices();
  const deliveryId = info.delivery.id;
  const supplierId = info.delivery.supplierId;
  const [pending, setPendingState] = useState<Pending | null>(null);
  // Read by the queued scans, which may run before the next render.
  const pendingRef = useRef<Pending | null>(null);
  const setPending = useCallback((next: Pending | null) => {
    pendingRef.current = next;
    setPendingState(next);
  }, []);
  const heldRef = useRef(held);
  const setHeld = useCallback(
    (next: HeldCode[]) => {
      heldRef.current = next;
      onHeld(next);
    },
    [onHeld],
  );
  /** Parcels and field values a scan gave to an open line editor. */
  const [scanned, setScanned] = useState<Map<string, { packs: number; fill?: ScanFill }>>(
    new Map(),
  );
  const fillSeq = useRef(0);
  const [scan, setScan] = useState<{ state: 'idle' | 'matched' | 'unknown'; message?: string }>({
    state: 'idle',
  });
  const [editing, setEditing] = useState<string[]>([]);
  const [issues, setIssues] = useState<Map<string, LineIssues>>(new Map());
  const editorsRef = useRef<string[]>([]);
  const linesRef = useRef(info.lines);
  useLayoutEffect(() => {
    editorsRef.current = [...new Set([...editing, ...issues.keys()])].filter((id) =>
      info.lines.some((l) => l.id === id),
    );
    linesRef.current = info.lines;
  });
  const [deliveryIssue, setDeliveryIssue] = useState<string | null>(null);
  const [fault, setFault] = useState<string | null>(null);
  const token = useRef(0);
  const scanInput = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [lastAdd, setLastAddState] = useState<LastAdd | null>(null);
  // Read by the queued undo, so two taps never take back twice.
  const lastAddRef = useRef<LastAdd | null>(null);
  const setLastAdd = useCallback((next: LastAdd | null) => {
    lastAddRef.current = next;
    setLastAddState(next);
  }, []);
  const [confirmRemove, setConfirmRemove] = useState<DeliveryLine | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Scans and undos run one after the other: two quick reads of one code make two packs.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // On the phone app a focused field raises the on-screen keyboard over the camera button.
  const keyboardFirst = !isMobileApp();
  // Focus before the first paint so a scan typed right after the screen appears never splits
  // between the global scanner hook and the field.
  useLayoutEffect(() => {
    if (keyboardFirst) scanInput.current?.focus();
  }, [keyboardFirst]);

  const guard = useCallback(async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (e) {
      // Refused because validated elsewhere: what is on screen is reported when it is left.
      if (!isNotOpen(e)) setFault(errorMessage(e));
    }
  }, []);

  const enqueue = useCallback(
    (work: () => Promise<void>) => {
      queue.current = queue.current.then(() => guard(work));
    },
    [guard],
  );

  // Every write of this screen goes through the lock: a second tap does nothing, what is being
  // written is disabled, and the scans wait for it.
  const lock = useWriteLock();
  const { run: runLocked, ref: lockRef, locked } = lock;
  const write = useCallback(
    (key: string, work: () => Promise<void>) => {
      setFault(null);
      runLocked(key, work, enqueue);
    },
    [runLocked, enqueue],
  );
  const validatedRef = useRef(false);
  // What the open forms hold, for the case where the delivery is validated elsewhere.
  const drafts = useRef<Drafts>({ lines: new Map() });
  /** New lines whose confirmation was tried. */
  const triedRef = useRef(new Set<string>());

  /** Scans waiting behind a write. */
  const deferredRef = useRef(0);

  /** D1: a complete scan is a line at once; the same code, lot and date again is one pack more. */
  const addScanned = useCallback(
    async (result: ScanResult, raw: string) => {
      const p = result.proposal!;
      const s = await kilo.state();
      const sp = s.supplierProducts.get(p.supplierProductId!);
      const product = sp ? s.products.get(sp.productId) : undefined;
      if (!sp || !product || p.priceMicros === null) return;
      const byWeight = product.saleUnit === 'kg';
      const lot = p.lotNumber?.trim() || null;
      const same = s
        .activeLines(deliveryId)
        .find(
          (l) =>
            l.supplierProductId === sp.id && l.lotNumber === lot && l.expiry === (p.expiry || null),
        );
      let line;
      let previous: LastAdd['before'] = null;
      if (same) {
        previous = {
          packCount: same.packCount,
          netWeightGrams: same.netWeightGrams,
          netUnits: same.netUnits,
        };
        const perPack = byWeight ? (p.netWeightGrams ?? sp.packSizeGrams) : null;
        let netWeightGrams: number | null = null;
        if (same.netWeightGrams !== null) {
          netWeightGrams = perPack ? same.netWeightGrams + perPack : null;
        } else if (byWeight && p.netWeightGrams && sp.packSizeGrams) {
          netWeightGrams = sp.packSizeGrams * same.packCount + p.netWeightGrams;
        }
        line = await kilo.updateDraftLine(deliveryId, same.id, {
          packCount: same.packCount + 1,
          netWeightGrams,
          netUnits:
            same.netUnits !== null && sp.packSizeUnits ? same.netUnits + sp.packSizeUnits : null,
        });
        if (autoAdded.delete(same.id)) autoAdded.add(line.id);
      } else {
        line = await kilo.addLine(deliveryId, {
          supplierProductId: sp.id,
          packCount: 1,
          netWeightGrams: byWeight ? p.netWeightGrams : null,
          priceMicros: p.priceMicros,
          lotNumber: lot,
          expiry: p.expiry,
          expiryKind: p.expiry ? kindOf(p.expiryKind, product.dlcKind) : null,
          origin: s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin ?? null,
          scannedCode: p.scannedCode,
        });
        autoAdded.add(line.id);
      }
      const detail = [
        t('receiving.count.packs', { count: line.packCount }),
        ...(lot ? [t('receiving.added.lot', { lot })] : []),
      ].join(' · ');
      setLastAdd({
        product: product.name,
        detail,
        priceReused: p.priceFromLastReceipt,
        lineId: line.id,
        before: previous,
      });
      setScan({ state: 'matched', message: product.name });
      setOutcome({
        status: 'recognised',
        title: product.name,
        message: t('receiving.added.message'),
        raw,
        added: true,
      });
      signalScan(true);
    },
    [kilo, deliveryId, autoAdded, setLastAdd],
  );

  const processScan = useCallback(
    async (raw: string, known?: ScanResult) => {
      const result: ScanResult = known ?? (await kilo.scan(deliveryId, raw));
      if (result.complete && result.proposal?.supplierProductId) {
        await addScanned(result, raw);
        return;
      }
      const mine = ++token.current;
      const s = await kilo.state();
      const m = result.match;
      const announce = (status: Outcome['status'], message: string, title?: string) => {
        setLastAdd(null);
        setOutcome({ status, message, title, raw });
        signalScan(status === 'recognised');
      };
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
          announce('recognised', t('receiving.scan.toComplete'), hit.product.name);
          setPending({
            kind: 'line',
            spId: hit.sp.id,
            product: hit.product.name,
            packaging: packLabel(hit.sp, hit.product),
            match: 'alias',
            init: initFromScan(result.decoded, hit.product, hit.sp, originOf(hit.product)),
            raw,
            n: mine,
            priceReused: result.proposal?.priceFromLastReceipt,
            missing: result.missing,
            suggestion: suggestionOf(m),
            rememberable: result.rememberable,
          });
          return;
        }
        case 'choose-pack': {
          const products = new Set(m.options.map((o) => o.productId));
          const text = t(
            products.size > 1 ? 'receiving.scan.chooseProduct' : 'receiving.scan.choosePack',
          );
          setScan({ state: 'matched', message: text });
          announce('recognised', text);
          setPending({
            kind: 'choose',
            options: m.options,
            decoded: result.decoded,
            raw,
            suggestion: suggestionOf(m),
          });
          return;
        }
        case 'gtin-other-supplier':
          setScan({ state: 'matched', message: t('receiving.scan.otherSupplier') });
          announce('recognised', t('receiving.scan.otherSupplier'));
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
          announce('unknown', t('receiving.scan.unknown'));
          setPending({ kind: 'search', gtin: m.gtin, decoded: result.decoded, raw });
          // Not awaited: the next scans must not wait for the network.
          void guard(async () => {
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
                rememberable: result.rememberable,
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
                rememberable: result.rememberable,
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
          });
          return;
        }
        case 'create':
          setScan({ state: 'unknown', message: t('receiving.scan.unknown') });
          announce('unknown', t('receiving.scan.unknown'));
          setPending({
            rememberable: result.rememberable,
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
          announce(
            c ? 'recognised' : 'unknown',
            c
              ? t('receiving.bin.found', { code: c.qrCode })
              : t('receiving.bin.unknown', { code: m.binId }),
          );
          setPending({ kind: 'bin', code: m.binId, containerId: c?.id ?? null });
          return;
        }
        case 'rejected':
          setScan({ state: 'unknown', message: t('receiving.scan.rejected') });
          announce('error', t('receiving.scan.rejected'));
          setPending({ kind: 'rejected', errors: m.errors, raw, decoded: result.decoded });
          return;
      }
    },
    [kilo, deliveryId, lookup, data.containers, guard, addScanned, setLastAdd, setPending],
  );

  const giveToEditor = useCallback((editor: string, more: number, fill?: Omit<ScanFill, 'seq'>) => {
    const seq = fill ? ++fillSeq.current : 0;
    setScanned((cur) => {
      const next = new Map(cur);
      const was = next.get(editor) ?? { packs: 0 };
      next.set(editor, {
        packs: was.packs + more,
        fill: fill ? { ...was.fill, ...fill, seq } : was.fill,
      });
      return next;
    });
  }, []);

  const refuseScan = useCallback(
    (raw: string) => onRefused({ items: [describeUnrecorded({ code: raw })], codes: [raw] }),
    [onRefused],
  );
  const processOrRefuse = useCallback(
    async (raw: string) => {
      try {
        await processScan(raw);
      } catch (e) {
        if (!isNotOpen(e)) throw e;
        refuseScan(raw);
      }
    },
    [processScan, refuseScan],
  );

  /**
   * One scan, whatever read it. With a line or a form waiting for a confirmation, a code is never
   * applied silently nor lost: it adds a pack to the line made from the same code, fills its lot or
   * date, or waits.
   */
  const onScan = useCallback(
    (raw: string, field: HTMLElement | null = null) => {
      const later = () => {
        deferredRef.current++;
        enqueue(() => {
          deferredRef.current--;
          return handle();
        });
      };
      const handle = async (): Promise<void> => {
        // Something is being written: a scan, even read just before the tap, waits for it, so
        // that it is not given to a form whose values are already taken.
        if (lockRef.current.size > 0) return later();
        if (validatedRef.current) return onLateScan(raw);
        // Validated elsewhere: nothing more is recorded here.
        const state = await kilo.state();
        if (state.deliveries.get(deliveryId)?.delivery.status !== 'open') return refuseScan(raw);
        if (lockRef.current.size > 0) return later();
        const open = pendingRef.current;
        const editors = editorsRef.current;
        const holding = open !== null && HOLDING.has(open.kind);
        if (!holding && editors.length === 0) {
          await processOrRefuse(raw);
          return;
        }
        const result = await kilo.scan(deliveryId, raw);
        // Tapped while the code was being read.
        if (lockRef.current.size > 0) return later();
        const decoded = result.decoded;
        const isKnown =
          decoded.gtin !== undefined ||
          decoded.embedded !== undefined ||
          KNOWN_STEPS.has(result.match.step);
        // A field of a line written meanwhile is gone.
        const inField = field?.isConnected ? editorOf(field) : null;
        const scanning = open?.kind === 'line' ? newEditor(open.n) : null;
        const only = [...(scanning ? [scanning] : []), ...editors];
        const target = inField ?? (only.length === 1 ? only[0]! : null);
        const lotField = inField !== null && field?.dataset['field'] === 'lot';
        if (!isKnown && target !== null) {
          // Core decides what proves a text is GS1: bare « 10245 » does not.
          const gs1 = decoded.kind === 'gs1' && decoded.gs1Evidence;
          if (gs1 && (decoded.lot || decoded.expiry)) {
            giveToEditor(target, 0, {
              ...(decoded.lot ? { lot: decoded.lot } : {}),
              ...(decoded.expiry
                ? { dlc: frDate(decoded.expiry.date), dlcKind: decoded.expiry.kind }
                : {}),
            });
            signalScan(true);
            return;
          }
          const unreadable = decoded.errors.some((x) => x === 'invalid_chars' || x === 'too_long');
          if (lotField && !gs1 && !unreadable) {
            // Exactly as read: nothing is cut off a lot number.
            giveToEditor(target, 0, { lot: raw });
            signalScan(true);
            return;
          }
        }
        const same = [
          ...(open?.kind === 'line' && open.raw === raw ? [scanning!] : []),
          ...editors.filter((id) => linesRef.current.find((l) => l.id === id)?.scannedCode === raw),
        ][0];
        if (same !== undefined) {
          giveToEditor(same, 1);
          setOutcome({
            status: 'recognised',
            message: t('receiving.held.packAdded'),
            raw,
            added: true,
          });
          signalScan(true);
          return;
        }
        setHeld([...heldRef.current, { raw, ...(lotField ? { lotEditor: inField } : {}) }]);
        setOutcome({ status: 'recognised', message: t('receiving.held.camera'), raw });
        // The sound of a refusal: nothing was recorded.
        signalScan(false);
      };
      setFault(null);
      enqueue(handle);
    },
    [
      kilo,
      deliveryId,
      enqueue,
      processOrRefuse,
      refuseScan,
      giveToEditor,
      setHeld,
      lockRef,
      onLateScan,
    ],
  );

  useScanner(onScan, true, { fields: { self: () => scanInput.current } });

  const continueHeld = () =>
    write('held', async () => {
      const [next, ...rest] = heldRef.current;
      if (next === undefined) return;
      setHeld(rest);
      await processOrRefuse(next.raw);
    });

  /** The person knows better: a code read in « N° de lot » is the lot number, as read. */
  const takeHeldAsLot = (editor: string) => {
    const [first, ...rest] = heldRef.current;
    if (!first) return;
    giveToEditor(editor, 0, { lot: first.raw });
    setHeld(rest);
    setOutcome(null);
    setDeliveryIssue(null);
  };

  // ---- line actions ----
  // Queued with the scans: a code read right after a confirmation sees the line closed.
  const confirmNew = (p: Extract<Pending, { kind: 'line' }>, v: LineConfirm) =>
    write(newEditor(p.n), async () => {
      const s = await kilo.state();
      const sp = s.supplierProducts.get(p.spId);
      const product = sp ? s.products.get(sp.productId) : undefined;
      if (!sp || !product) return;
      const expiry = isoFromFr(v.dlc) ?? '';
      triedRef.current.add(newEditor(p.n));
      await kilo.addLine(deliveryId, {
        supplierProductId: sp.id,
        packCount: v.packs,
        ...netQuantity(product, sp, v, p.init),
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

  const forgetLine = (lineId: string) => {
    editorsRef.current = editorsRef.current.filter((x) => x !== lineId);
    setScanned((cur) => {
      const next = new Map(cur);
      next.delete(lineId);
      return next;
    });
    setEditing((cur) => cur.filter((x) => x !== lineId));
    setIssues((cur) => {
      const next = new Map(cur);
      next.delete(lineId);
      return next;
    });
  };

  const confirmEdit = (line: DeliveryLine, init: LineInit, v: LineConfirm) =>
    write(line.id, async () => {
      setLastAdd(null);
      const s = await kilo.state();
      const sp = s.supplierProducts.get(line.supplierProductId);
      const product = sp ? s.products.get(sp.productId) : undefined;
      if (!sp || !product) return;
      const expiry = isoFromFr(v.dlc) ?? '';
      const changed = v.quantity !== init.quantity || v.packs !== line.packCount;
      await kilo.updateDraftLine(deliveryId, line.id, {
        packCount: v.packs,
        ...(changed ? netQuantity(product, sp, v, init) : {}),
        priceMicros: v.priceMicros,
        lotNumber: v.lot || null,
        expiry: expiry || null,
        expiryKind: expiry ? v.kind : null,
        origin: v.origin || null,
      });
      // Typed by hand from now on: removing it asks first.
      autoAdded.delete(line.id);
      forgetLine(line.id);
    });

  /** A removal or an undo refused because the delivery was validated meanwhile. */
  const orStale = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (e) {
      if (!isNotOpen(e)) throw e;
      onRefused({ items: [], codes: [], action: true });
    }
  };

  // The dialog that asked stays until the line is removed: on a failure it says why.
  const remove = (lineId: string) => {
    write(`remove:${lineId}`, async () => {
      await orStale(async () => {
        await kilo.removeLine({ deliveryId, lineId });
        autoAdded.delete(lineId);
        forgetLine(lineId);
        if (lastAddRef.current?.lineId === lineId) setLastAdd(null);
        setDeliveryIssue(null);
        setOutcome(null);
        setScan({ state: 'idle' });
        setFeedback(t('receiving.lines.removed'));
      });
      setConfirmRemove(null);
    });
  };

  const requestRemove = (line: DeliveryLine) => {
    setFeedback(null);
    setFault(null);
    if (autoAdded.has(line.id)) remove(line.id);
    else setConfirmRemove(line);
  };

  const undo = () =>
    write('undo', () =>
      orStale(async () => {
        const last = lastAddRef.current;
        if (!last) return;
        setLastAdd(null);
        if (last.before) {
          const line = await kilo.updateDraftLine(deliveryId, last.lineId, last.before);
          if (autoAdded.delete(last.lineId)) autoAdded.add(line.id);
        } else {
          await kilo.removeLine({ deliveryId, lineId: last.lineId });
          autoAdded.delete(last.lineId);
        }
        setOutcome(null);
        setScan({ state: 'idle' });
      }),
    );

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
        priceReused: isPriceReused(data, sp.id, sp.purchasePriceHtMicros),
        suggestion: p.suggestion,
      });
    });

  /** Drop what is on screen and go back to scanning. */
  const dismiss = () => {
    token.current++;
    setPending(null);
    setOutcome(null);
    setScan({ state: 'idle' });
  };

  const openSearch = () => {
    token.current++;
    setPending({ kind: 'name', code: codeOf(pending), back: pending });
  };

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
    write(FORM, async () => {
      const s = await kilo.state();
      const product = s.products.get(p.productId);
      if (!product) return;
      // The receiver confirmed or edited the suggested pack size and price: they are not copied.
      const reference = {
        packSizeGrams: product.saleUnit === 'kg' ? v.packSizeAmount : null,
        packSizeUnits: product.saleUnit === 'kg' ? null : v.packSizeAmount,
        purchasePriceHtMicros: v.priceMicros,
      };
      if (p.correction) {
        await applyCorrection(p.correction, product, { newReference: reference });
        return;
      }
      const linked =
        p.raw && isLinkable(p.raw)
          ? await kilo.linkCode({
              raw: p.raw,
              supplierId,
              productId: product.id,
              newReference: reference,
            })
          : null;
      const sp =
        linked?.supplierProduct ??
        (await kilo.createSupplierProduct({
          ...reference,
          supplierId,
          productId: product.id,
          gtin: p.gtin,
        }));
      setPending({
        kind: 'line',
        spId: sp.id,
        product: product.name,
        packaging: packLabel(sp, product),
        match: 'gtin',
        rememberable: linked?.rememberable,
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
    write(FORM, async () => {
      const newProduct = {
        name: v.name,
        category: v.category,
        kind: v.kind,
        saleUnit: v.saleUnit,
        vatBps: v.vatBps,
        allergens: v.allergens,
        defaultOrigin: v.origin || null,
      };
      const reference = {
        packSizeGrams: v.saleUnit === 'kg' ? v.packSizeAmount : null,
        packSizeUnits: v.saleUnit === 'piece' ? v.packSizeAmount : null,
        purchasePriceHtMicros: v.priceMicros,
      };
      let product: Product;
      let sp: SupplierProduct;
      if (p.correction) {
        product = await kilo.createProduct(newProduct);
        if (v.lowStockThreshold !== null)
          await kilo.saveLowStockThreshold(product.id, v.lowStockThreshold);
        await applyCorrection(p.correction, product, { newReference: reference });
        return;
      }
      if (p.raw && isLinkable(p.raw)) {
        // Product, reference and code in one write.
        const res = await kilo.createFromScan({
          raw: p.raw,
          supplierId,
          product: newProduct,
          reference,
        });
        product = res.product;
        sp = res.supplierProduct;
      } else {
        product = await kilo.createProduct(newProduct);
        sp = await kilo.createSupplierProduct({
          ...reference,
          supplierId,
          productId: product.id,
          gtin: p.gtin ?? null,
        });
      }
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
        rememberable: p.rememberable,
      });
    });

  /** « Ce n'est pas le bon produit »: the code moves, then the open line follows. */
  const applyCorrection = async (c: Correction, product: Product, target: CorrectionTarget) => {
    const sp = await correctCode(kilo, {
      raw: c.raw,
      supplierId,
      productId: product.id,
      ...target,
    });
    setLastAdd(null);
    setOutcome(null);
    setScan({ state: 'matched', message: product.name });
    setFeedback(t('receiving.wrongProduct.done', { product: product.name }));
    if (c.lineId) {
      const ids = await moveLines(kilo, {
        deliveryId,
        raw: c.raw,
        lineId: c.lineId,
        fromSupplierProductId: c.fromSpId,
        product,
        supplierProduct: sp,
      });
      // The receiver checks quantity and price of the right product.
      setEditing((cur) => [...cur, ...ids]);
      setPending(null);
      return;
    }
    const s = await kilo.state();
    setPending({
      kind: 'line',
      spId: sp.id,
      product: product.name,
      packaging: packLabel(sp, product),
      match: 'edit',
      init: initFromScan(
        c.decoded,
        product,
        sp,
        s.lastOriginByProduct.get(product.id) ?? product.defaultOrigin ?? '',
      ),
      raw: c.raw,
      n: ++token.current,
    });
  };

  const startCorrection = (correction: Correction) => {
    token.current++;
    setFeedback(null);
    if (correction.lineId) setEditing((cur) => cur.filter((x) => x !== correction.lineId));
    setPending({
      kind: 'name',
      code: { raw: correction.raw, decoded: correction.decoded },
      back: correction.back,
      correction,
    });
  };

  const cancelCorrection = (c: Correction) => {
    if (c.lineId) setEditing((cur) => [...cur, c.lineId!]);
    setPending(c.back);
  };

  const pickByName = (hit: NameHit, code: CodeContext | null, correction?: Correction) =>
    write(FORM, async () => {
      const s = await kilo.state();
      const sp = hit.sp;
      if (correction && sp) {
        await applyCorrection(correction, hit.product, { supplierProductId: sp.id });
        return;
      }
      if (!sp) {
        // Known from another supplier only: the reference is created after the receiver confirms
        // its pack size and price (suggested from the other supplier, never copied silently).
        const sourceIds = [...s.supplierProducts.values()]
          .filter((x) => x.productId === hit.product.id)
          .map((x) => x.id);
        setScan({ state: 'matched', message: hit.product.name });
        setPending({
          kind: 'other',
          gtin: code?.decoded?.gtin ?? null,
          productId: hit.product.id,
          sourceIds,
          decoded: code?.decoded ?? null,
          raw: code?.raw ?? '',
          correction,
        });
        return;
      }
      // The scanned code is attached to the chosen product now; a misread one cannot be.
      const linked =
        code && isLinkable(code.raw)
          ? await kilo.linkCode({
              raw: code.raw,
              supplierId,
              productId: hit.product.id,
              supplierProductId: sp.id,
            })
          : null;
      setScan({ state: 'matched', message: hit.product.name });
      setPending({
        kind: 'line',
        spId: sp.id,
        product: hit.product.name,
        packaging: packLabel(sp, hit.product),
        match: 'edit',
        init: initFromScan(
          code?.decoded ?? null,
          hit.product,
          sp,
          s.lastOriginByProduct.get(hit.product.id) ?? hit.product.defaultOrigin ?? '',
        ),
        raw: code?.raw ?? '',
        n: ++token.current,
        priceReused: isPriceReused(data, sp.id, sp.purchasePriceHtMicros),
        rememberable: linked?.rememberable,
      });
    });

  const createByName = (name: string, code: CodeContext | null, correction?: Correction) => {
    setScan({ state: 'idle' });
    setPending({
      kind: 'create',
      source: 'new',
      decoded: code?.decoded ?? null,
      raw: code?.raw ?? '',
      gtin: code?.decoded?.gtin,
      defaults: defaultsFor(code?.decoded ?? null, name),
      correction,
    });
  };

  const [pourLine, setPourLine] = useState('');
  const pour = (containerId: string, lineId: string) =>
    write(FORM, async () => {
      setLastAdd(null);
      await orStale(async () => {
        await kilo.updateDraftLine(deliveryId, lineId, { toBin: true, binId: containerId });
        setPending(null);
        setScan({ state: 'idle' });
      });
    });

  const validate = () => {
    write('validate', async () => {
      // A code read before this tap has not had its turn: validating now would leave it out.
      if (deferredRef.current > 0) return;
      if (heldRef.current.length > 0) {
        setDeliveryIssue(t('receiving.held.blocksValidation'));
        return;
      }
      const res = await kilo.validateDelivery(deliveryId);
      if (res.ok) {
        validatedRef.current = true;
        const s = await kilo.state();
        onValidated({
          lots: res.events.filter((e) => e.type === 'lot.created').length,
          labels: res.events.filter((e) => e.type === 'label.queued').length,
          notRemembered: res.codesNotRemembered.map((c) => ({
            code: c.code,
            product: s.products.get(c.ownerProductId)?.name ?? '',
          })),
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
    });
  };

  // ---- derived view ----
  const lines = info.lines;
  const productOfLine = (spId: string) => {
    const sp = data.supplierProducts.get(spId);
    const product = sp ? data.products.get(sp.productId) : undefined;
    return sp && product ? { sp, product } : null;
  };
  // ---- validated elsewhere ----
  /** What is on screen and was not recorded. */
  const collect = (): Unrecorded => {
    const items: string[] = [];
    const codes: string[] = [];
    /** A line not recorded yet: the parcel scanned for it and the added ones are still to receive. */
    const newLine = (editor: string, line: NewLineInfo, code: string | null, tried: boolean) => {
      const draft = drafts.current.lines.get(editor);
      if (code === null && !draft?.changed && !tried) return;
      const values = draft?.values ?? line.init;
      items.push(
        describeUnrecorded({
          product: line.product,
          quantity: values.quantity ? values.quantity * values.packs : undefined,
          unit: line.unit,
          lot: values.lot,
          dlc: values.dlc,
          dlcKind: draft ? draft.values.dlcKind : line.init.kind,
        }),
      );
      const parcels = 1 + (scanned.get(editor)?.packs ?? 0);
      if (code) codes.push(...Array<string>(parcels).fill(code));
    };
    /**
     * A recorded line may already be in stock: only the parcels scanned onto it while it was open
     * are still to receive.
     */
    const recordedLine = (id: string) => {
      const draft = drafts.current.lines.get(id);
      if (!draft?.line) return;
      const { product, unit, code } = draft.line;
      const parcels = scanned.get(id)?.packs ?? 0;
      if (!draft.changed && parcels === 0) return;
      const { opened, values } = draft;
      items.push(
        t('receiving.validatedElsewhere.edit', {
          product,
          changes: describeChanges(opened, values, unit),
        }),
      );
      if (code) codes.push(...Array<string>(parcels).fill(code));
    };
    const p = pendingRef.current;
    const withCode = (code: string, parts: UnrecordedParts = {}) => {
      items.push(describeUnrecorded({ ...parts, code: code || undefined }));
      if (code) codes.push(code);
    };
    const correction =
      p?.kind === 'name' || p?.kind === 'create' || p?.kind === 'other' ? p.correction : undefined;
    if (correction?.lineId) {
      // « Ce n’est pas le bon produit » on a recorded line: an edit of that line too.
      const product = productOfLine(correction.fromSpId)?.product.name ?? '';
      items.push(t('receiving.validatedElsewhere.productChange', { product }));
      const parcels = scanned.get(correction.lineId)?.packs ?? 0;
      codes.push(...Array<string>(parcels).fill(correction.raw));
    } else if (p?.kind === 'line') {
      const key = newEditor(p.n);
      const unit = productOfLine(p.spId)?.product.saleUnit ?? 'kg';
      newLine(
        key,
        { product: p.product, unit, init: p.init },
        p.raw || null,
        triedRef.current.has(key),
      );
    } else if (p?.kind === 'create') {
      const form = drafts.current.product;
      // A name without a code was typed in the search.
      const typed = form?.changed || (p.source === 'new' && !p.raw && p.defaults.name !== '');
      if (p.raw || typed)
        withCode(p.raw, {
          product: form?.name || undefined,
          lot: p.decoded?.lot,
          dlc: p.decoded?.expiry ? frDate(p.decoded.expiry.date) : undefined,
          dlcKind: p.decoded?.expiry?.kind,
        });
    } else if (p?.kind === 'other') {
      if (p.raw || drafts.current.reference?.changed)
        withCode(p.raw, { product: data.products.get(p.productId)?.name });
    } else if (p?.kind === 'name') {
      if (p.code) withCode(p.code.raw);
    } else if (p?.kind === 'choose' || p?.kind === 'search') {
      withCode(p.raw);
    }
    for (const id of new Set([...editing, ...issues.keys()])) recordedLine(id);
    return { items, codes };
  };
  const collectRef = useRef(collect);
  useLayoutEffect(() => {
    collectRef.current = collect;
  });
  const status = info.delivery.status;
  const goneRef = useRef(false);
  useEffect(() => {
    if (status === 'open' || locked.size > 0) return;
    // After the scans already queued: what they put on screen is counted.
    enqueue(async () => {
      if (goneRef.current || validatedRef.current || lockRef.current.size > 0) return;
      goneRef.current = true;
      onGone(collectRef.current());
    });
  }, [status, locked, enqueue, lockRef, onGone]);

  const editorIds = new Set([...editing, ...issues.keys()]);
  const tableLines = lines.filter((l) => !editorIds.has(l.id));
  const bulkLines = lines.filter(
    (l) => productOfLine(l.supplierProductId)?.product.kind === 'bulk',
  );
  const step = lines.length === 0 ? 0 : issues.size > 0 || editing.length > 0 ? 1 : 2;

  const views = tableLines.map((l) => {
    const hit = productOfLine(l.supplierProductId);
    const unit = hit?.product.saleUnit ?? 'kg';
    const qty =
      unit === 'kg'
        ? (l.netWeightGrams ?? (hit?.sp.packSizeGrams ? hit.sp.packSizeGrams * l.packCount : null))
        : (l.netUnits ?? (hit?.sp.packSizeUnits ? hit.sp.packSizeUnits * l.packCount : null));
    return {
      line: l,
      hit,
      remove: () => requestRemove(l),
      qty: qty === null ? '' : fmtQty(qty, unit),
      bin: l.binId ? data.containers.find((c) => c.id === l.binId) : undefined,
      reused: isPriceReused(data, l.supplierProductId, l.priceMicros),
      edit: () => setEditing((cur) => [...cur, l.id]),
    };
  });
  const rows: DataTableRow[] = views.map(({ line: l, hit, qty, bin, reused, edit, remove }) => ({
    product: hit?.product.name ?? '',
    packs: l.packCount,
    qty,
    lot: l.lotNumber ?? '',
    dlc: l.expiry ? frDate(l.expiry) : '',
    price: reused ? (
      <Stack gap={1}>
        <Text as="span">{eurPrecise(l.priceMicros)}</Text>
        <Badge tone="info">{t('receiving.price.reused')}</Badge>
      </Stack>
    ) : (
      eurPrecise(l.priceMicros)
    ),
    bin: bin ? <Badge tone="lilac">{bin.qrCode}</Badge> : '',
    actions: (
      <Inline gap={2} justify="end">
        <Button
          variant="ghost"
          aria-label={`${t('receiving.lines.remove')} : ${hit?.product.name ?? ''}`}
          onClick={remove}
        >
          {t('receiving.lines.remove')}
        </Button>
        <Button variant="secondary" icon="edit" onClick={edit}>
          {t('receiving.lines.edit')}
        </Button>
      </Inline>
    ),
  }));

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

  const heldEditor = held[0]?.lotEditor;
  // Offered only while the line whose « N° de lot » read the code is still on screen.
  const heldEditorShown =
    heldEditor !== undefined &&
    !locked.has(heldEditor) &&
    ((pending?.kind === 'line' && newEditor(pending.n) === heldEditor) ||
      editorIds.has(heldEditor));

  const formBusy = locked.has(FORM);
  const validating = locked.has('validate');
  const newLineBusy = validating || (pending?.kind === 'line' && locked.has(newEditor(pending.n)));

  const decisionPending = pending !== null && outcome !== null && !outcome.added;
  const closeCamera = () => setCamera(false);
  const linkFromCamera = () => {
    openSearch();
    closeCamera();
  };
  const overlayActions = outcome && (
    <Inline gap={3} justify="center">
      {outcome.added && (
        <Button variant="secondary" size="lg" onClick={() => onScan(outcome.raw)}>
          {t('receiving.camera.addPack')}
        </Button>
      )}
      {outcome.added && lastAdd && (
        <Button variant="secondary" size="lg" disabled={locked.has('undo')} onClick={undo}>
          {t('receiving.added.undo')}
        </Button>
      )}
      {pending && REVEAL[pending.kind] && (
        <Button variant="primary" size="lg" onClick={closeCamera}>
          {t(REVEAL[pending.kind]!)}
        </Button>
      )}
      {(pending?.kind === 'create' || pending?.kind === 'search') && (
        <Button variant="secondary" size="lg" onClick={linkFromCamera}>
          {t('receiving.link.open')}
        </Button>
      )}
      {pending?.kind === 'rejected' && (
        <Button variant="secondary" size="lg" onClick={linkFromCamera}>
          {t('receiving.search.open')}
        </Button>
      )}
      {decisionPending && (
        <Button variant="secondary" size="lg" onClick={dismiss}>
          {t('receiving.camera.skip')}
        </Button>
      )}
    </Inline>
  );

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
      <DeliveryIssues deliveryId={deliveryId} />
      <Button
        variant="secondary"
        size="xl"
        block
        icon="scan"
        onClick={() => {
          setOutcome(null);
          setCamera(true);
        }}
      >
        {t('receiving.camera.open')}
      </Button>
      <StepIndicator
        steps={[t('receiving.step.scan'), t('receiving.step.check'), t('receiving.step.validate')]}
        current={step}
      />
      <ScanField
        inputRef={scanInput}
        autoFocus={keyboardFirst}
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
          <Button
            variant="secondary"
            icon="search"
            disabled={newLineBusy || formBusy}
            onClick={openSearch}
          >
            {t('receiving.search.open')}
          </Button>
        </Inline>
      )}
      {fault && (
        <Banner tone="danger" title={t('receiving.fault')}>
          {fault}
        </Banner>
      )}
      {lastAdd && (
        <Banner
          tone="success"
          title={t('receiving.added.title', { product: lastAdd.product })}
          action={
            <Button variant="secondary" disabled={locked.has('undo')} onClick={undo}>
              {t('receiving.added.undo')}
            </Button>
          }
        >
          {lastAdd.priceReused
            ? `${lastAdd.detail} · ${t('receiving.price.reusedLong')}`
            : lastAdd.detail}
        </Banner>
      )}

      <HeldCodes
        codes={held}
        lineOpen={(pending !== null && HOLDING.has(pending.kind)) || editorIds.size > 0}
        onContinue={continueHeld}
        onUseAsLot={heldEditorShown ? () => takeHeldAsLot(heldEditor) : undefined}
        onDiscard={() => {
          setHeld(heldRef.current.slice(1));
          setDeliveryIssue(null);
        }}
      />

      {pending?.kind === 'search' && <Banner tone="info" title={t('receiving.off.searching')} />}
      {pending?.kind === 'rejected' && (
        <Banner
          tone="warning"
          title={t('receiving.scan.rejectedTitle')}
          action={
            <Button icon="search" onClick={openSearch}>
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
          linksCode={pending.code !== null && isLinkable(pending.code.raw)}
          onPick={(h) => pickByName(h, pending.code, pending.correction)}
          onCreate={(name) => createByName(name, pending.code, pending.correction)}
          // The code stays: closing the search comes back to what was on screen.
          busy={formBusy}
          onClose={() =>
            pending.correction ? cancelCorrection(pending.correction) : setPending(pending.back)
          }
        />
      )}
      {pending?.kind === 'choose' && (
        <ChoosePanel
          options={pending.options}
          suggestion={pending.suggestion}
          productOfLine={productOfLine}
          onChoose={(id) => void choosePack(pending, id)}
        />
      )}
      {pending?.kind === 'other' && (
        <SupplierReferenceForm
          key={pending.productId}
          onDraft={(d) => (drafts.current.reference = d)}
          product={data.products.get(pending.productId)?.name ?? ''}
          supplier={info.supplierName}
          saleUnit={data.products.get(pending.productId)?.saleUnit ?? 'kg'}
          suggestion={suggestFor(pending)}
          busy={formBusy}
          onSubmit={(v) => confirmOther(pending, v)}
          onCancel={() => (pending.correction ? cancelCorrection(pending.correction) : dismiss())}
        />
      )}
      {((pending?.kind === 'create' && !pending.correction) || pending?.kind === 'search') && (
        <Inline justify="end">
          <Button
            variant="secondary"
            size="lg"
            icon="search"
            disabled={formBusy}
            onClick={openSearch}
          >
            {t('receiving.link.open')}
          </Button>
        </Inline>
      )}
      {(pending?.kind === 'create' || pending?.kind === 'line') &&
        pending.rememberable === false && (
          <Banner tone="warning" title={t('receiving.notRememberable.title')}>
            {t('receiving.notRememberable.body')}
          </Banner>
        )}
      {pending?.kind === 'create' && (
        <ProductForm
          key={pending.raw || 'manual'}
          onDraft={(d) => (drafts.current.product = d)}
          source={pending.source}
          defaults={pending.defaults}
          notice={pending.notice}
          showLowStock={session.user?.role === 'manager'}
          busy={formBusy}
          onSubmit={(v) => submitProduct(pending, v)}
          onCancel={() => (pending.correction ? cancelCorrection(pending.correction) : dismiss())}
        />
      )}
      {pending?.kind === 'line' && pending.suggestion && (
        <Banner tone="warning" title={t('receiving.suggestion.title')}>
          {pending.suggestion}
        </Banner>
      )}
      {pending?.kind === 'line' && (pending.missing?.length ?? 0) > 0 && (
        <Banner
          tone="info"
          title={t('receiving.missing', {
            fields: pending.missing!.map((f) => t(`receiving.missing.${f}`)).join(', '),
          })}
        />
      )}
      {pending?.kind === 'line' && (
        <LineEditor
          priceReused={pending.priceReused}
          key={pending.n}
          product={pending.product}
          packaging={pending.packaging}
          match={pending.match}
          init={pending.init}
          kind={productOfLine(pending.spId)?.product.kind ?? 'packaged'}
          saleUnit={productOfLine(pending.spId)?.product.saleUnit ?? 'kg'}
          focusMissing={!camera}
          onDraft={(d) => drafts.current.lines.set(newEditor(pending.n), d)}
          id={`${EDITOR_ID}${newEditor(pending.n)}`}
          scannedPacks={scanned.get(newEditor(pending.n))?.packs}
          scanFill={scanned.get(newEditor(pending.n))?.fill}
          onWrongProduct={
            pending.raw &&
            isLinkable(pending.raw) &&
            (pending.match === 'alias' || pending.match === 'gtin' || pending.match === 'edit')
              ? () =>
                  startCorrection({
                    raw: pending.raw,
                    fromSpId: pending.spId,
                    lineId: null,
                    decoded: decodeScan(pending.raw),
                    back: pending,
                  })
              : undefined
          }
          busy={newLineBusy}
          onConfirm={(v) => confirmNew(pending, v)}
          onCancel={dismiss}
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
                    disabled={formBusy}
                    onClick={() => pourSelected && pour(container.id, pourSelected.id)}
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
          const init = initFromLine(l, hit.product, hit.sp);
          const code = l.scannedCode;
          return (
            <Stack gap={2} key={l.id}>
              {iss?.other && <Banner tone="danger" title={iss.other} />}
              <LineEditor
                key={l.id}
                id={`${EDITOR_ID}${l.id}`}
                onDraft={(d) =>
                  drafts.current.lines.set(l.id, {
                    ...d,
                    line: {
                      product: hit.product.name,
                      unit: hit.product.saleUnit,
                      code: l.scannedCode ?? null,
                    },
                  })
                }
                scannedPacks={scanned.get(l.id)?.packs}
                scanFill={scanned.get(l.id)?.fill}
                product={hit.product.name}
                packaging={packLabel(hit.sp, hit.product)}
                match="edit"
                init={init}
                kind={hit.product.kind}
                saleUnit={hit.product.saleUnit}
                focusMissing={!camera}
                errors={{ lot: iss?.lot, dlc: iss?.dlc }}
                confirmLabel={t('receiving.lines.save')}
                onWrongProduct={
                  code && isLinkable(code)
                    ? () =>
                        startCorrection({
                          raw: code,
                          fromSpId: l.supplierProductId,
                          lineId: l.id,
                          decoded: decodeScan(code),
                          back: null,
                        })
                    : undefined
                }
                busy={validating || locked.has(l.id)}
                onConfirm={(v) => confirmEdit(l, init, v)}
                onCancel={issues.has(l.id) ? undefined : () => forgetLine(l.id)}
              />
              <Inline justify="end">
                <Button
                  variant="ghost"
                  aria-label={`${t('receiving.lines.remove')} : ${hit.product.name}`}
                  disabled={validating || locked.has(l.id)}
                  onClick={() => requestRemove(l)}
                >
                  {t('receiving.lines.remove')}
                </Button>
              </Inline>
            </Stack>
          );
        })}

      <Stack gap={2}>
        <b className="heading">{t('receiving.lines.title', { count: lines.length })}</b>
        <ActionFeedback message={feedback ?? undefined} onDismiss={() => setFeedback(null)} />
        {tableLines.length > 0 ? (
          <>
            <Show below="md">
              <Stack gap={3}>
                {views.map(({ line: l, hit, qty, bin, reused, edit, remove }) => (
                  <ReceptionLineCard
                    key={l.id}
                    product={hit?.product.name ?? ''}
                    packaging={hit ? packLabel(hit.sp, hit.product) : ''}
                    note={reused ? t('receiving.price.reusedLong') : undefined}
                    packs={l.packCount}
                    quantity={qty || undefined}
                    lot={l.lotNumber ?? undefined}
                    dlc={l.expiry ? frDate(l.expiry) : undefined}
                    dlcKind={kindOf(l.expiryKind, hit?.product.dlcKind ?? 'DLC')}
                    origin={l.origin ?? ''}
                    priceMicros={l.priceMicros}
                    bin={bin?.qrCode}
                    onEdit={edit}
                    onRemove={remove}
                    labels={cardLabels()}
                  />
                ))}
              </Stack>
            </Show>
            <Show above="md">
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
            </Show>
          </>
        ) : (
          lines.length === 0 && <small className="caption">{t('receiving.lines.empty')}</small>
        )}
      </Stack>
      <Inline justify="end">
        <Button
          variant="pay"
          size="xl"
          icon="check"
          disabled={validating || formBusy}
          onClick={validate}
        >
          {t('receiving.validate.button')}
        </Button>
      </Inline>
      {confirmRemove && (
        <Dialog
          danger
          title={t('receiving.lines.removeTitle')}
          confirmLabel={t('receiving.lines.removeConfirm')}
          cancelLabel={t('common.cancel')}
          confirmDisabled={locked.has(`remove:${confirmRemove.id}`)}
          cancelDisabled={locked.has(`remove:${confirmRemove.id}`)}
          onConfirm={() => remove(confirmRemove.id)}
          onCancel={() => {
            if (!lockRef.current.has(`remove:${confirmRemove.id}`)) setConfirmRemove(null);
          }}
        >
          <Stack gap={3}>
            <Text>
              {t('receiving.lines.removeBody', {
                product: productOfLine(confirmRemove.supplierProductId)?.product.name ?? '',
              })}
            </Text>
            {fault && <Banner tone="danger" title={fault} />}
          </Stack>
        </Dialog>
      )}
      {camera && (
        <ReceivingCamera
          paused={decisionPending}
          status={outcome?.status ?? 'searching'}
          message={outcome?.message}
          lastResult={
            outcome?.title
              ? { title: outcome.title, detail: outcome.added ? lastAdd?.detail : undefined }
              : undefined
          }
          count={t(lines.length > 1 ? 'receiving.count.lines' : 'receiving.count.line', {
            count: lines.length,
          })}
          actions={fault ? <Banner tone="danger" title={fault} /> : (overlayActions ?? undefined)}
          onCode={onScan}
          onClose={closeCamera}
          onManualEntry={() => {
            closeCamera();
            // After the overlay gave the focus back.
            setTimeout(() => scanInput.current?.focus(), 0);
          }}
        />
      )}
    </Stack>
  );
}

/** Several references fit one code: two pack sizes of a product, or different products. */
function ChoosePanel({
  options,
  suggestion,
  productOfLine,
  onChoose,
}: {
  options: PackOption[];
  suggestion?: string;
  productOfLine: (spId: string) => { sp: SupplierProduct; product: Product } | null;
  onChoose: (spId: string) => void;
}) {
  const several = new Set(options.map((o) => o.productId)).size > 1;
  const title = t(several ? 'receiving.chooseProduct.title' : 'receiving.choosePack.title');
  return (
    <Panel raised>
      <Stack gap={3}>
        <b className="heading">{title}</b>
        <small className="caption">
          {t(several ? 'receiving.chooseProduct.body' : 'receiving.choosePack.body')}
        </small>
        {suggestion && (
          <Banner tone="warning" title={t('receiving.suggestion.title')}>
            {suggestion}
          </Banner>
        )}
        <Stack gap={2}>
          {options.map((o) => {
            const hit = productOfLine(o.id);
            return (
              <Button key={o.id} variant="secondary" size="lg" block onClick={() => onChoose(o.id)}>
                {hit ? `${hit.product.name} · ${packLabel(hit.sp, hit.product)}` : o.id}
              </Button>
            );
          })}
        </Stack>
      </Stack>
    </Panel>
  );
}
