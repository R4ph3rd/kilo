import type { ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { eur, microsToCents } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { IconButton } from '../IconButton/IconButton';

export interface TicketLineProps extends CommonProps {
  name: string;
  detail: string;
  /**
   * Quantity shown as a large pill before the name so it stands out (already formatted: « ×3 » for
   * pieces, « 0,742 kg » for a weight exactly as read). Optional: without it the quantity stays in `detail`.
   */
  quantity?: string;
  /** Line amount after any line discount, integer micro-euros. */
  total: number;
  /**
   * Cancelled line: struck through with an Annulée badge, no remove button, and excluded from
   * the ticket total. It stays visible for the anti-fraud trace.
   */
  voided?: boolean;
  /** Line discount already applied to `total`, integer micro-euros. Hidden when it rounds to 0,00 €. */
  discount?: number;
  /** Bulk lines: container weight, string exactly as read (no unit, shown in kg). */
  tare?: string;
  /** Bulk lines: net weight, string exactly as read (no unit, shown in kg). */
  net?: string;
  /** Origin printed on the weighed label (already translated, for example « France »). */
  origin?: string;
  /**
   * Short note printed under the line as a small amber badge with an icon (already translated,
   * for example « Contrôle de stock »). Hidden on a cancelled line.
   */
  marker?: string;
  onRemove?: () => void;
  /** Selected line (chosen for a line discount or a cancel). Ignored on a cancelled line. */
  selected?: boolean;
  /** Makes the line selectable: the name and detail become a button (48 px or more). */
  onSelect?: () => void;
  /** Action bar shown under the line while it is selected (for example Remise, Annuler). */
  actions?: ReactNode;
}

export function TicketLine({
  name,
  detail,
  quantity,
  total,
  voided,
  discount = 0,
  tare,
  net,
  origin,
  marker,
  onRemove,
  selected,
  onSelect,
  actions,
  className,
  id,
  'data-testid': testId,
}: TicketLineProps) {
  const meta = [
    tare !== undefined && `Tare ${tare} kg`,
    net !== undefined && `Net ${net} kg`,
    origin && `Origine : ${origin}`,
  ].filter(Boolean);
  const selectable = !!onSelect && !voided;
  const isSelected = selectable && !!selected;
  const main = (
    <>
      <b>
        {isSelected && <Icon name="check" size={18} />}
        {name}
      </b>
      <small>{detail}</small>
      {meta.length > 0 && <small className="kl-line__meta">{meta.join(' · ')}</small>}
      {microsToCents(discount) > 0 && (
        <small className="kl-line__discount">Remise −{eur(discount)}</small>
      )}
      {marker && !voided && (
        <Badge tone="amber" icon="alert" className="kl-line__marker">
          {marker}
        </Badge>
      )}
    </>
  );
  return (
    <div
      className={cx('kl-line', voided && 'is-void', isSelected && 'is-selected', className)}
      id={id}
      data-testid={testId}
    >
      {quantity && (
        <span className="kl-line__qty" data-testid="line-qty">
          {quantity}
        </span>
      )}
      {selectable ? (
        <button
          type="button"
          className="kl-line__main kl-line__select"
          aria-pressed={isSelected}
          onClick={onSelect}
        >
          {main}
        </button>
      ) : (
        <div className="kl-line__main">{main}</div>
      )}
      <output>{eur(total)}</output>
      {voided ? (
        <Badge>Annulée</Badge>
      ) : (
        <IconButton icon="trash" label={'Annuler la ligne ' + name} onClick={onRemove} />
      )}
      {isSelected && actions && <div className="kl-line__actions">{actions}</div>}
    </div>
  );
}
