import { useId, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { assertMicros, eur } from '../eur/eur';
import { Icon } from '../Icon/Icon';
import { OrderStatusBadge } from '../OrderStatusBadge/OrderStatusBadge';
import type { OrderStatus } from '../OrderStatusBadge/orderStatus';
import { Toggle } from '../Toggle/Toggle';

export interface OrderDetailLine {
  id: string;
  name: string;
  /** Already formatted: « 2 pièces », « 500 g à peser ». */
  quantity: string;
  estimated?: boolean;
  /** Integer micro-euros. */
  total: number;
  unavailable?: boolean;
  /** Locks the line's « Indisponible » switch. */
  toggleDisabled?: boolean;
  /** Caption under the switch, for example why it is locked. Already translated. */
  toggleHint?: string;
}

export interface OrderDetailContact {
  name?: string;
  /** As typed by the customer. */
  phone?: string;
  /** `tel:` link of the call button; absent = no button. */
  phoneHref?: string;
}

export interface OrderDetailLabels {
  lines: string;
  unavailable: string;
  unavailableBadge: string;
  estimated: string;
  contact: string;
  call: string;
  pickup: string;
  total: string;
  estimatedTotal: string;
}

const DEFAULT_LABELS: OrderDetailLabels = {
  lines: 'Articles',
  unavailable: 'Indisponible',
  unavailableBadge: 'Non servi',
  estimated: 'estimé',
  contact: 'Client',
  call: 'Appeler',
  pickup: 'Retrait',
  total: 'Total TTC',
  estimatedTotal: 'Total estimé TTC',
};

export interface OrderDetailProps extends CommonProps {
  status: OrderStatus;
  slot: string;
  lines: OrderDetailLine[];
  /** Total of the lines still served, integer micro-euros, computed by the app. */
  total: number;
  contact?: OrderDetailContact;
  /** Replaces or completes the contact (loading, offline: « Coordonnées indisponibles hors ligne »). */
  contactNotice?: ReactNode;
  /** With it, each line has an « Indisponible » switch. Omit once the order is ready. */
  onToggleUnavailable?: (lineId: string, unavailable: boolean) => void;
  labels?: Partial<OrderDetailLabels>;
}

/** Content of the order `Dialog`: contact, slot, lines, total. */
export function OrderDetail({
  status,
  slot,
  lines,
  total,
  contact,
  contactNotice,
  onToggleUnavailable,
  labels,
  className,
  id,
  'data-testid': testId,
}: OrderDetailProps) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const hintId = useId();
  assertMicros(total, 'total');
  const estimated = lines.some((line) => line.estimated && !line.unavailable);
  return (
    <div className={cx('kl-odetail', className)} id={id} data-testid={testId}>
      <div className="kl-odetail__meta">
        <OrderStatusBadge status={status} />
        <span>
          {l.pickup} : <b>{slot}</b>
        </span>
      </div>
      {(contact || contactNotice) && (
        <div className="kl-odetail__contact" role="group" aria-label={l.contact}>
          <Icon name="user" />
          <div>
            {contact?.name && <b>{contact.name}</b>}
            {contact?.phone && <span>{contact.phone}</span>}
            {contactNotice && <small>{contactNotice}</small>}
          </div>
          {contact?.phoneHref && (
            <a className="kl-btn kl-btn--secondary kl-btn--md" href={contact.phoneHref}>
              <Icon name="phone" />
              <span>{l.call}</span>
            </a>
          )}
        </div>
      )}
      <ul className="kl-olines" aria-label={l.lines}>
        {lines.map((line) => {
          assertMicros(line.total, 'line total');
          return (
            <li key={line.id} className={cx('kl-oline', line.unavailable && 'is-void')}>
              <div className="kl-oline__main">
                <b>{line.name}</b>
                <small>
                  {line.quantity}
                  {line.estimated ? ` (${l.estimated})` : ''}
                </small>
                {line.unavailable && (
                  <Badge tone="amber" icon="alert">
                    {l.unavailableBadge}
                  </Badge>
                )}
              </div>
              <span className="kl-oline__total">
                {line.estimated ? '≈\u00a0' : ''}
                {eur(line.total)}
              </span>
              {onToggleUnavailable && (
                <span
                  className="kl-oline__toggle"
                  role="group"
                  aria-label={line.name}
                  aria-describedby={line.toggleHint ? `${hintId}-${line.id}` : undefined}
                >
                  <Toggle
                    label={l.unavailable}
                    checked={!!line.unavailable}
                    disabled={!!line.toggleDisabled}
                    onChange={(v) => onToggleUnavailable(line.id, v)}
                  />
                  {line.toggleHint && (
                    <small id={`${hintId}-${line.id}`} className="kl-oline__hint">
                      {line.toggleHint}
                    </small>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="kl-ototal">
        <span>{estimated ? l.estimatedTotal : l.total}</span>
        <output>
          {estimated ? '≈\u00a0' : ''}
          {eur(total)}
        </output>
      </div>
    </div>
  );
}
