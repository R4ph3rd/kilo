import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { CommonProps } from '../../internal/cx';
import { cx } from '../../internal/cx';
import { Dialog as UiDialog, DialogContent, DialogTitle } from '../../ui/dialog';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';

/** Where a dialog grows from: a rectangle, an element (re-measured on close) or a ref to one. */
export type DialogOrigin = DOMRect | HTMLElement | RefObject<HTMLElement | null>;

export interface DialogProps extends CommonProps {
  title: string;
  /** Width: `md` (`size-dialog-w`, default) or `lg` (`size-dialog-lg-w`), for a detail window hosting a compact table. */
  size?: 'md' | 'lg';
  children: ReactNode;
  /** Required unless `blocking`. */
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Information only: a single close button (`closeLabel`, Fermer), focused on open. Escape and the button call `onCancel`. `confirmLabel`, `onConfirm` and `danger` are ignored. */
  info?: boolean;
  closeLabel?: string;
  /** Disables the confirm button (for example while a form is incomplete). Cancel and Escape stay available. */
  confirmDisabled?: boolean;
  /** Render without the scrim (for documentation or embedding). */
  inline?: boolean;
  /** Long operation: no action buttons, Escape and scrim do nothing, focus stays on the dialog, aria-busy. Put a ProgressBar in children. */
  blocking?: boolean;
  /** Close cross at the top right (calls `onCancel`). Default true; never shown when `blocking`. */
  closeButton?: boolean;
  /** Accessible name of the close cross. Default « Fermer la fenêtre » (distinct from the info button `closeLabel`). */
  dismissLabel?: string;
  /** A click on the scrim calls `onCancel`. Default true, except for a `danger` dialog (default false: a destructive confirm is not dismissed by a stray tap). Never when `blocking`. */
  dismissOnScrim?: boolean;
  /**
   * Element (or rectangle) the dialog grows out of, for example the table row that was clicked.
   * The box animates from that rectangle to its final place (transform and opacity only) and,
   * on cancel or confirm, back to it when the element is still in the DOM; `onCancel` and
   * `onConfirm` are then called when the closing animation ends. Without `origin`: no
   * animation. Under reduced motion nothing moves and the callbacks are immediate.
   */
  origin?: DialogOrigin;
  onConfirm?: () => void;
  onCancel?: () => void;
}

const FALLBACK_MS = 240;

const rectOf = (o: DialogOrigin | undefined): DOMRect | undefined => {
  if (!o) return undefined;
  if ('getBoundingClientRect' in o) return o.isConnected ? o.getBoundingClientRect() : undefined;
  if ('current' in o) {
    const el = o.current;
    return el?.isConnected ? el.getBoundingClientRect() : undefined;
  }
  return o;
};

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** FLIP keyframes moving the box between its final rectangle and the origin rectangle. */
const flipFrame = (from: DOMRect, to: DOMRect): Keyframe => {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const sx = to.width ? from.width / to.width : 1;
  const sy = to.height ? from.height / to.height : 1;
  return { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0 };
};

/** Number of open modal dialogs: the page behind scrolls only when it reaches zero. */
let scrollLocks = 0;
let savedOverflow = '';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  title,
  size = 'md',
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  danger,
  info,
  closeLabel = 'Fermer',
  confirmDisabled,
  onConfirm,
  onCancel,
  inline,
  blocking,
  closeButton = true,
  dismissLabel = 'Fermer la fenêtre',
  dismissOnScrim,
  origin,
  className,
  id,
  'data-testid': testId,
}: DialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);
  const durationMs = () => {
    const v = ref.current ? getComputedStyle(ref.current).getPropertyValue('--kl-dialog-ms') : '';
    const n = parseFloat(v);
    return Number.isFinite(n) && n > 0 ? n : FALLBACK_MS;
  };
  const easing = () =>
    (ref.current && getComputedStyle(ref.current).getPropertyValue('--kl-spring').trim()) ||
    'ease-out';
  // Grow out of the origin (FLIP: the real box is laid out at its final place, then moved back).
  useLayoutEffect(() => {
    const box = ref.current;
    if (inline || !origin || !box || typeof box.animate !== 'function' || reducedMotion()) return;
    const from = rectOf(origin);
    if (!from) return;
    const opts = { duration: durationMs(), easing: 'ease-out' };
    scrimRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], opts);
    box.animate([flipFrame(from, box.getBoundingClientRect()), { transform: 'none', opacity: 1 }], {
      ...opts,
      easing: easing(),
    });
    // Only on mount: a later change of origin must not replay the animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Close back to the origin when it is still on screen, then call the callback.
  const close = useCallback(
    (cb?: () => void) => {
      const box = ref.current;
      const to = !inline && box ? rectOf(origin) : undefined;
      if (!cb || closing.current) return;
      if (!to || !box || typeof box.animate !== 'function' || reducedMotion()) {
        cb();
        return;
      }
      closing.current = true;
      const opts = { duration: durationMs(), easing: 'ease-in', fill: 'forwards' as const };
      scrimRef.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], opts);
      const anim = box.animate(
        [{ transform: 'none', opacity: 1 }, flipFrame(to, box.getBoundingClientRect())],
        opts,
      );
      const done = () => {
        closing.current = false;
        cb();
      };
      if (anim.finished) anim.finished.then(done, done);
      else done();
    },
    [origin, inline],
  );
  const cancel = () => close(onCancel);
  // Focus rules of the till, kept on top of the Radix focus trap: the first body control or Annuler
  // on open (never the close cross), the box itself when blocking, and the opener again on close.
  const focusInitial = useCallback(() => {
    if (blocking) ref.current?.focus();
    else
      ref.current
        ?.querySelector<HTMLElement>(
          FOCUSABLE.split(', ')
            .map((f) => `${f}:not(.kl-dialog__close)`)
            .join(', '),
        )
        ?.focus();
  }, [blocking]);
  // Remember the opener once per opening (before focus moves in) and lock the page scroll.
  useEffect(() => {
    if (inline) return;
    const previous = document.activeElement as HTMLElement | null;
    // Scroll lock on the page behind (the dialog body scrolls instead).
    if (scrollLocks++ === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--scrollLocks === 0) document.body.style.overflow = savedOverflow;
      previous?.focus?.();
    };
  }, [inline]);
  useEffect(() => {
    if (!inline) focusInitial();
  }, [inline, focusInitial]);
  // Escape and, when blocking, Tab. The Tab loop of a normal modal is the Radix focus trap. Escape
  // stays on the React handler (not on Radix's document listener) so that a control inside the dialog
  // can keep it for itself with stopPropagation (table drag, swipe row, inline edit).
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (blocking) {
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        ref.current?.focus();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      cancel();
    }
  };
  const boxProps = {
    ref,
    onKeyDown,
    className: cx('kl-dialog', size === 'lg' && 'kl-dialog--lg', className),
    id,
    'data-testid': testId,
    'aria-busy': blocking ? true : undefined,
  };
  const content = (heading: ReactNode) => (
    <>
      <div className="kl-dialog__head">
        {heading}
        {closeButton && !blocking && (
          <IconButton className="kl-dialog__close" icon="x" label={dismissLabel} onClick={cancel} />
        )}
      </div>
      <div className="kl-dialog__body">{children}</div>
      {!blocking && (
        <div className="kl-dialog__actions">
          {info ? (
            <Button variant="primary" size="lg" onClick={cancel}>
              {closeLabel}
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="lg" onClick={cancel}>
                {cancelLabel}
              </Button>
              <Button
                variant={danger ? 'danger' : 'primary'}
                size="lg"
                disabled={confirmDisabled}
                onClick={() => close(onConfirm)}
              >
                {confirmLabel}
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
  if (inline) {
    return (
      <div
        {...boxProps}
        role="dialog"
        aria-modal={false}
        aria-labelledby={titleId}
        tabIndex={blocking ? -1 : undefined}
      >
        {content(
          <h2 id={titleId} className="title">
            {title}
          </h2>,
        )}
      </div>
    );
  }
  return (
    <UiDialog open>
      <div
        ref={scrimRef}
        className="kl-scrim"
        // Radix turns pointer events off on the page: the scrim keeps them to receive its own click.
        style={{ pointerEvents: 'auto' }}
        onMouseDown={(e) => {
          if (blocking) e.preventDefault();
          else if (e.target === e.currentTarget && (dismissOnScrim ?? !danger)) cancel();
        }}
      >
        <DialogContent
          {...boxProps}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            focusInitial();
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          {content(
            <DialogTitle asChild>
              <h2 className="title">{title}</h2>
            </DialogTitle>,
          )}
        </DialogContent>
      </div>
    </UiDialog>
  );
}
