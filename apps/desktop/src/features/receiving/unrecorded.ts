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

export interface EditValues {
  packs: number;
  quantity?: number;
  lot: string;
  dlc: string;
  dlcKind: 'DLC' | 'DDM';
  origin: string;
  price: string;
}

const orCleared = (value: string, text: string, label: string): string =>
  value ? text : t('receiving.validatedElsewhere.cleared', { field: t(label) });

/** The fields of a recorded line that were changed and not written. */
export function describeChanges(from: EditValues, to: EditValues, unit: 'kg' | 'piece'): string {
  const changes: string[] = [];
  if (to.packs !== from.packs || to.quantity !== from.quantity)
    changes.push(
      to.quantity
        ? describeUnrecorded({ quantity: to.quantity * to.packs, unit })
        : orCleared('', '', 'receiving.validatedElsewhere.field.quantity'),
    );
  if (to.lot !== from.lot)
    changes.push(
      orCleared(
        to.lot,
        describeUnrecorded({ lot: to.lot }),
        'receiving.validatedElsewhere.field.lot',
      ),
    );
  if (to.dlc !== from.dlc || to.dlcKind !== from.dlcKind)
    changes.push(
      orCleared(
        to.dlc,
        describeUnrecorded({ dlc: to.dlc, dlcKind: to.dlcKind }),
        'receiving.validatedElsewhere.field.expiry',
      ),
    );
  if (to.origin !== from.origin)
    changes.push(
      orCleared(
        to.origin,
        t('receiving.validatedElsewhere.origin', { origin: to.origin }),
        'receiving.validatedElsewhere.field.origin',
      ),
    );
  if (to.price !== from.price)
    changes.push(
      orCleared(
        to.price,
        t('receiving.validatedElsewhere.price', { price: to.price }),
        'receiving.validatedElsewhere.field.price',
      ),
    );
  return changes.join(' · ');
}
