// Warnings of the two-devices cases: what happened, on which devices, which goods, what to do.
// Nothing here changes stock: a person settles each case.
import type { AlertLine, AlertLot, DeliveryAlert, Kilo, OpeningConflict } from '@kilo/db';
import { isMobileDeviceId } from '../../app/access';
import { t } from '../../i18n';
import { fmtQty, frDate } from '../../lib/format';

export const readDeliveryIssues = async (k: Kilo): Promise<DeliveryAlert[]> =>
  k.queries.deliveryIssues();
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
