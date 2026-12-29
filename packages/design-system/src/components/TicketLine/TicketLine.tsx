import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Badge } from '../Badge/Badge';
import { eur, microsToCents } from '../eur/eur';
import { IconButton } from '../IconButton/IconButton';

/** Gesture constants (behaviour, not visual values). */
const SWIPE_SLOP = 8; // pointer travel before a gesture is read as horizontal or vertical
const REVEAL_FALLBACK = 132; // width of the revealed actions when it cannot be measured
const OVERSHOOT = 1.15; // rubber band past the fully open position

export interface TicketLineActions {
  /** Line discount (Remise). The button is absent when not given. */
  onDiscount?: () => void;
  /** Cancel the line (Supprimer). The button is absent when not given. */
  onRemove?: () => void;
}

export interface TicketLineLabels {
  discount: string;
  remove: string;
  /** Read by screen readers on the focusable line. */
  hint: string;
}

const DEFAULT_LABELS: TicketLineLabels = {
  discount: 'Remise',
  remove: 'Supprimer',
  hint: 'Flèche gauche ou Entrée pour afficher Remise et Supprimer, Échap pour fermer',
};

export interface TicketLineProps extends CommonProps {
  name: string;
  /** Sub-line under the name (for example « 0,742 kg × 6,30 €/kg »). Optional: omit it, or use `compact`, for a name-only line. */
  detail?: string;
  /** Name-only line: hides `detail` and the tare, net and origin line. Quantity, total, discount and marker stay. */
  compact?: boolean;
  /**
   * Quantity shown as a large pill before the name so it stands out (already formatted: « ×3 » for
   * pieces, « 0,742 kg » for a weight exactly as read).
   */
  quantity?: string;
  /** Line amount after any line discount, integer micro-euros. */
  total: number;
  /** Cancelled line: struck through with an Annulée badge, not swipeable, excluded from the ticket total. */
  voided?: boolean;
  /** Line discount already applied to `total`, integer micro-euros. Hidden when it rounds to 0,00 €. */
  discount?: number;
  /** Bulk lines: container weight, string exactly as read (no unit, shown in kg). */
  tare?: string;
  /** Bulk lines: net weight, string exactly as read (no unit, shown in kg). */
  net?: string;
  /** Origin printed on the weighed label (already translated). */
  origin?: string;
  /** Short amber note printed under the line (already translated). Hidden on a cancelled line. */
  marker?: string;
  /**
   * Swipe actions. Swiping the line to the left (touch or mouse drag), or ArrowLeft / Enter on the
   * focused line, reveals two round buttons. Not available on a cancelled line.
   */
  actions?: TicketLineActions;
  /** Controlled open state of the swipe actions. Uncontrolled when omitted. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Words of the buttons, already translated (French defaults). */
  labels?: Partial<TicketLineLabels>;
}

export function TicketLine({
  name,
  detail,
  compact,
  quantity,
  total,
  voided,
  discount = 0,
  tare,
  net,
  origin,
  marker,
  actions,
  open,
  onOpenChange,
  labels,
  className,
  id,
  'data-testid': testId,
}: TicketLineProps) {
  const L = { ...DEFAULT_LABELS, ...labels };
  const meta = compact
    ? []
    : [
        tare !== undefined && `Tare ${tare} kg`,
        net !== undefined && `Net ${net} kg`,
        origin && `Origine : ${origin}`,
      ].filter(Boolean);
  const swipeable = !!actions && !voided && (!!actions.onDiscount || !!actions.onRemove);

  const hintId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{
    x: number;
    y: number;
    from: number;
    mode: 'pending' | 'swipe';
    reveal: number;
  } | null>(null);
  const dragged = useRef(false);
  const [innerOpen, setInnerOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const isOpen = swipeable && (open ?? innerOpen);

  const setOpen = (next: boolean) => {
    if (next === isOpen) return;
    if (open === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  // A tap or press outside the line closes it, so at most one line is open at a time.
  useEffect(() => {
    if (!isOpen) return;
    const away = (e: Event) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  });

  const paint = (x: number | null, reveal: number) => {
    const el = wrapRef.current;
    if (!el) return;
    if (x === null) {
      el.style.removeProperty('--kl-swipe-x');
      el.style.removeProperty('--kl-swipe-p');
    } else {
      el.style.setProperty('--kl-swipe-x', `${x}px`);
      el.style.setProperty('--kl-swipe-p', String(Math.min(1, Math.max(0, -x / reveal))));
    }
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!swipeable || (e.pointerType === 'mouse' && e.button !== 0)) return;
    dragged.current = false;
    if ((e.target as HTMLElement).closest('.kl-swipe__actions')) return;
    const reveal = actionsRef.current?.offsetWidth || REVEAL_FALLBACK;
    gesture.current = {
      x: e.clientX,
      y: e.clientY,
      from: isOpen ? -reveal : 0,
      mode: 'pending',
      reveal,
    };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.mode === 'pending') {
      if (Math.abs(dy) > SWIPE_SLOP && Math.abs(dy) > Math.abs(dx)) {
        gesture.current = null; // vertical: the list scrolls
        return;
      }
      if (Math.abs(dx) <= SWIPE_SLOP) return;
      g.mode = 'swipe';
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic pointer: no capture */
      }
    }
    paint(Math.min(0, Math.max(-g.reveal * OVERSHOOT, g.from + dx)), g.reveal);
  };
  const settle = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.mode !== 'swipe') return;
    setDragging(false);
    paint(null, g.reveal);
    dragged.current = true; // the click that follows a drag is not a tap (consumed by onClick or the next press)
    const x = Math.min(0, g.from + (e.clientX - g.x));
    setOpen(cancelled ? isOpen : x < -g.reveal / 2);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!swipeable) return;
    // Closing keys work from the line and from the action buttons, which hold the focus after opening.
    if ((e.key === 'Escape' || e.key === 'ArrowRight') && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      fgRef.current?.focus();
      return;
    }
    if (e.target !== fgRef.current) return;
    if (e.key === 'ArrowLeft' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => {
        if (fgRef.current?.dataset.open === 'true')
          actionsRef.current?.querySelector('button')?.focus();
      });
    }
  };

  const row = (
    <div
      className={cx('kl-line', voided && 'is-void', !swipeable && className)}
      id={swipeable ? undefined : id}
      data-testid={swipeable ? undefined : testId}
    >
      {quantity && (
        <span className="kl-line__qty" data-testid="line-qty">
          {quantity}
        </span>
      )}
      <div className="kl-line__main">
        <b>{name}</b>
        {!compact && detail && <small>{detail}</small>}
        {meta.length > 0 && <small className="kl-line__meta">{meta.join(' · ')}</small>}
        {microsToCents(discount) > 0 && (
          <small className="kl-line__discount">Remise −{eur(discount)}</small>
        )}
        {marker && !voided && (
          <Badge tone="amber" icon="alert" className="kl-line__marker">
            {marker}
          </Badge>
        )}
      </div>
      <output>{eur(total)}</output>
      {voided && <Badge>Annulée</Badge>}
    </div>
  );
  if (!swipeable) return row;

  const run = (fn?: () => void) => () => {
    fn?.();
    setOpen(false);
  };
  return (
    <div
      ref={wrapRef}
      onKeyDown={onKeyDown}
      className={cx('kl-swipe', isOpen && 'is-open', dragging && 'is-dragging', className)}
      id={id}
      data-testid={testId}
    >
      <div className="kl-swipe__actions" ref={actionsRef}>
        {actions.onDiscount && (
          <IconButton
            icon="percent"
            variant="secondary"
            label={`${L.discount} : ${name}`}
            className="kl-swipe__btn"
            tabIndex={isOpen ? 0 : -1}
            onClick={run(actions.onDiscount)}
          />
        )}
        {actions.onRemove && (
          <IconButton
            icon="trash"
            variant="danger"
            label={`${L.remove} : ${name}`}
            className="kl-swipe__btn"
            tabIndex={isOpen ? 0 : -1}
            onClick={run(actions.onRemove)}
          />
        )}
      </div>
      <div
        className="kl-swipe__fg"
        ref={fgRef}
        role="group"
        tabIndex={0}
        aria-label={name}
        aria-describedby={hintId}
        data-open={isOpen}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={(e) => settle(e, false)}
        onPointerCancel={(e) => settle(e, true)}
        onClick={() => {
          const wasDrag = dragged.current;
          dragged.current = false;
          if (isOpen && !wasDrag) setOpen(false);
        }}
      >
        {row}
        <span id={hintId} className="kl-sr">
          {L.hint}
        </span>
      </div>
    </div>
  );
}
