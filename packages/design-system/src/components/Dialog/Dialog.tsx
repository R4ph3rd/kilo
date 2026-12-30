import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { CommonProps } from '../../internal/cx';
import { cx } from '../../internal/cx';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';

export interface DialogProps extends CommonProps {
  title: string;
  children: ReactNode;
  /** Required unless `blocking`. */
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Information only: a single close button (`closeLabel`, Fermer), focused on open. Escape and the button call `onCancel`. `confirmLabel`, `onConfirm` and `danger` are ignored. */
  info?: boolean;
  closeLabel?: string;
  /** Disables the confirm button (for example while a form is incomplete). Cancel and Escape stay available, unless `cancelDisabled`. */
  confirmDisabled?: boolean;
  /** Nothing closes the dialog through `onCancel` for now (for example while saving): cancel button (or info button) and close cross disabled, Escape and scrim inert. Ignored when `blocking`. */
  cancelDisabled?: boolean;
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
  onConfirm?: () => void;
  onCancel?: () => void;
}

/** Number of open modal dialogs: the page behind scrolls only when it reaches zero. */
let scrollLocks = 0;
let savedOverflow = '';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Annuler',
  danger,
  info,
  closeLabel = 'Fermer',
  confirmDisabled,
  cancelDisabled,
  onConfirm,
  onCancel,
  inline,
  blocking,
  closeButton = true,
  dismissLabel = 'Fermer la fenêtre',
  dismissOnScrim,
  className,
  id,
  'data-testid': testId,
}: DialogProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  // Modal only: move focus in on open, give it back on close.
  useEffect(() => {
    if (inline) return;
    const previous = document.activeElement as HTMLElement | null;
    if (blocking) ref.current?.focus();
    else
      ref.current
        ?.querySelector<HTMLElement>(
          FOCUSABLE.split(', ')
            .map((f) => `${f}:not(.kl-dialog__close)`)
            .join(', '),
        )
        ?.focus();
    // Scroll lock on the page behind (the dialog body scrolls instead).
    if (scrollLocks++ === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    return () => {
      if (--scrollLocks === 0) document.body.style.overflow = savedOverflow;
      previous?.focus?.();
    };
  }, [inline, blocking]);
  // Disabling the focused button would drop focus out of the modal: keep it on the dialog.
  useEffect(() => {
    if (inline || blocking || !cancelDisabled) return;
    const active = document.activeElement;
    if (!ref.current?.contains(active) || active?.matches(':disabled')) ref.current?.focus();
  }, [inline, blocking, cancelDisabled, confirmDisabled]);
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
      if (!cancelDisabled) onCancel?.();
      return;
    }
    if (e.key !== 'Tab' || inline) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      e.preventDefault();
      return;
    }
    const active = document.activeElement;
    if (
      e.shiftKey &&
      (active === first || active === ref.current || !ref.current?.contains(active))
    ) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !ref.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  const box = (
    <div
      ref={ref}
      onKeyDown={onKeyDown}
      className={cx('kl-dialog', className)}
      id={id}
      data-testid={testId}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby={titleId}
      aria-busy={blocking ? true : undefined}
      tabIndex={blocking || cancelDisabled !== undefined ? -1 : undefined}
    >
      <div className="kl-dialog__head">
        <h2 id={titleId} className="title">
          {title}
        </h2>
        {closeButton && !blocking && (
          <IconButton
            className="kl-dialog__close"
            icon="x"
            label={dismissLabel}
            disabled={cancelDisabled}
            onClick={onCancel}
          />
        )}
      </div>
      <div className="kl-dialog__body">{children}</div>
      {!blocking && (
        <div className="kl-dialog__actions">
          {info ? (
            <Button variant="primary" size="lg" disabled={cancelDisabled} onClick={onCancel}>
              {closeLabel}
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="lg" disabled={cancelDisabled} onClick={onCancel}>
                {cancelLabel}
              </Button>
              <Button
                variant={danger ? 'danger' : 'primary'}
                size="lg"
                disabled={confirmDisabled}
                onClick={onConfirm}
              >
                {confirmLabel}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
  return inline ? (
    box
  ) : (
    <div
      className="kl-scrim"
      onMouseDown={(e) => {
        if (blocking) e.preventDefault();
        else if (e.target !== e.currentTarget) return;
        // A tap on the scrim must not pull focus out while nothing can close the dialog.
        else if (cancelDisabled) e.preventDefault();
        else if (dismissOnScrim ?? !danger) onCancel?.();
      }}
    >
      {box}
    </div>
  );
}
