// Warnings of the two-devices cases: what happened, on which devices, which goods, what to do.
// Nothing here changes stock: a person settles each case.
import type { AlertLine, AlertLot, DeliveryAlert, Kilo, OpeningConflict } from '@kilo/db';
import { isMobileDeviceId } from '../../app/access';
import { t } from '../../i18n';
import { fmtQty, frDate } from '../../lib/format';

/** Above this many changed deliveries (first read, large sync), one pass over all is cheaper. */
const ONE_BY_ONE = 20;

type Seen = Map<string, { facts: string; cases: DeliveryAlert[] }>;
const seenBy = new WeakMap<Kilo, Seen>();

const order = (a: DeliveryAlert, b: DeliveryAlert) =>
  [a.date, a.deliveryId, a.issueId].join(' ') < [b.date, b.deliveryId, b.issueId].join(' ')
    ? -1
    : 1;

/**
 * Every open case, for the list and the summary. Only the deliveries whose facts changed since the
 * last read are checked again: a line written on one never re-checks the whole store.
 */
export async function readDeliveryIssues(k: Kilo): Promise<DeliveryAlert[]> {
  const s = await k.state();
  const seen: Seen = seenBy.get(k) ?? new Map();
  seenBy.set(k, seen);
  const changed = new Map<string, string>();
  for (const [id, d] of s.deliveries) {
    // Everything that can add or change a case; all of it only grows.
    const facts = [
      d.delivery.status,
      d.lineHistory.length,
      s.cancelledLines.get(id)?.size ?? 0,
      s.deliveryValidations.get(id)?.length ?? 0,
      s.deliveryLots.get(id)?.length ?? 0,
      s.suppliers.get(d.delivery.supplierId)?.name ?? '',
    ].join('|');
    if (seen.get(id)?.facts !== facts) changed.set(id, facts);
  }
  const all = changed.size > ONE_BY_ONE ? await k.queries.deliveryIssues() : null;
  for (const [id, facts] of changed) {
    const cases = all ? all.filter((i) => i.deliveryId === id) : await k.queries.deliveryIssues(id);
    seen.set(id, { facts, cases });
  }
  return (
    [...seen.values()]
      .flatMap((v) => v.cases)
      // Settling only removes a case: no need to check the delivery again.
      .filter((i) => !s.settledIssues.has(i.issueId))
      .sort(order)
  );
}
export const readOpeningConflicts = async (k: Kilo): Promise<OpeningConflict[]> =>
  k.queries.openingConflicts();

export interface CaseText {
  title: string;
  what: string;
  devices: string;
  goods: string[];
  todo: string;
}

/** « cet appareil », or a phone or another device with the end of its reference. */
export function deviceName(id: string, own: string | undefined): string {
  if (id === '') return t('issues.device.unknown');
  if (id === own) return t('issues.device.here');
  const ref = id.replace(/[^a-z0-9]/gi, '').slice(-4);
  return t(isMobileDeviceId(id) ? 'issues.device.phone' : 'issues.device.other', { ref });
}

const devicesText = (ids: string[], own: string | undefined) =>
  t('issues.devices', { devices: ids.map((id) => deviceName(id, own)).join(', ') });

const productName = (name: string) => name || t('issues.product.unknown');

const lotText = (lotNumber: string | null, expiry: string | null) =>
  [
    t('issues.lot', { lot: lotNumber || t('receiving.lines.noLot') }),
    expiry ? t('issues.date', { date: frDate(expiry) }) : '',
  ]
    .filter(Boolean)
    .join(', ');

function lineText(l: AlertLine, own: string | undefined): string {
  return t('issues.goods.line', {
    product: productName(l.productName),
    quantity:
      l.quantity === null
        ? t('issues.quantity.packs', { packs: l.packCount })
        : fmtQty(l.quantity, l.saleUnit),
    lot: lotText(l.lotNumber, l.expiry),
    device: deviceName(l.deviceId, own),
  });
}

function lotLine(
  l: Pick<AlertLot, 'productName' | 'quantity' | 'saleUnit' | 'lotNumber' | 'expiry' | 'deviceId'>,
  own: string | undefined,
): string {
  return t('issues.goods.lot', {
    product: productName(l.productName),
    quantity: fmtQty(l.quantity, l.saleUnit),
    lot: lotText(l.lotNumber, l.expiry),
    device: deviceName(l.deviceId, own),
  });
}

export function deliveryCaseText(
  issue: DeliveryAlert,
  own: string | undefined,
  open: boolean,
): CaseText {
  const code = issue.code;
  const lines = issue.lines.map((l) => lineText(l, own));
  const lots = issue.lots.map((l) => lotLine(l, own));
  return {
    title: t(`issues.${code}.title`),
    what: t(`issues.${code}.what`),
    devices: devicesText(issue.devices, own),
    goods: [...lines, ...lots],
    todo: t(
      code === 'line_changed_twice' && open ? `issues.${code}.todo.open` : `issues.${code}.todo`,
    ),
  };
}

export function openingCaseText(issue: OpeningConflict, own: string | undefined): CaseText {
  return {
    title: t('issues.opening.title'),
    what: t('issues.opening.what', { product: productName(issue.productName) }),
    devices: devicesText(issue.devices, own),
    goods: issue.lots.map((l) =>
      lotLine({ ...l, productName: issue.productName, saleUnit: issue.saleUnit }, own),
    ),
    todo: t('issues.opening.todo'),
  };
}
