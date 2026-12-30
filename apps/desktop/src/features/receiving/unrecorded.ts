/** What was not recorded on a delivery another device had validated (review round 3, R2). */
import { t } from '../../i18n';
import { fmtQty } from '../../lib/format';
import { shortCode } from './HeldCodes';

export interface Unrecorded {
  /** One sentence per thing not recorded. */
  items: string[];
  /** Codes to keep for the next delivery, one per parcel scanned. */
  codes: string[];
  /** A removal, an undo or a pouring was refused: nothing to name. */
  action?: boolean;
}

export const nothingLost = (u: Unrecorded): boolean =>
  u.items.length === 0 && u.codes.length === 0 && !u.action;

export interface UnrecordedParts {
  product?: string;
  /** Total: grams for kg products, pieces for piece products. */
  quantity?: number;
  unit?: 'kg' | 'piece';
  lot?: string;
  dlc?: string;
  dlcKind?: 'DLC' | 'DDM';
  code?: string;
}

export function describeUnrecorded(p: UnrecordedParts): string {
  return [
    p.product,
    p.quantity && p.unit
      ? t('receiving.validatedElsewhere.quantity', {
          quantity: fmtQty(p.unit === 'kg' ? p.quantity : p.quantity * 1000, p.unit),
        })
      : undefined,
    p.lot ? t('receiving.validatedElsewhere.lot', { lot: p.lot }) : undefined,
    p.dlc
      ? t('receiving.validatedElsewhere.expiry', {
          kind: t(p.dlcKind === 'DDM' ? 'receiving.kind.ddm' : 'receiving.kind.dlc'),
          date: p.dlc,
        })
      : undefined,
    p.code ? t('receiving.validatedElsewhere.code', { code: shortCode(p.code) }) : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}
