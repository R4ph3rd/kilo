import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { IconButton } from '../IconButton/IconButton';

export interface CartDrawerProps extends CommonProps {
  open: boolean;
  /** Heading, for example « Votre panier ». */
  title: string;
  onClose: () => void;
  /** The lines (`CartLine`), or an `EmptyState`. Scrolls. */
  children: ReactNode;
  /** Pinned under the lines: the `CartSummary`. */
  footer?: ReactNode;
  closeLabel?: string;
  /** Phones: cover the whole screen instead of a bottom sheet. */
  fullScreenOnMobile?: boolean;
  /** Render in the flow, without scrim and focus handling (documentation, previews). */
  inline?: boolean;
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Cart panel. Side panel from md, bottom sheet on phones. Modal: focus stays inside, Escape and the scrim close it. */
export function CartDrawer({
  open,
  title,
  onClose,
  children,
  footer,
  closeLabel = 'Fermer le panier',
  fullScreenOnMobile,
  inline,
  className,
  id,
  'data-testid': testId,
}: CartDrawerProps) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || inline) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => previous?.focus?.();
  }, [open, inline]);
  if (!open) return null;
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || inline) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !ref.current?.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !ref.current?.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };
  const panel = (
    <div
      ref={ref}
      onKeyDown={onKeyDown}
      className={cx(
        'kl-drawer',
        fullScreenOnMobile && 'kl-drawer--full',
        inline && 'kl-drawer--inline',
        className,
      )}
      id={id}
      data-testid={testId}
      role="dialog"
      aria-modal={!inline}
      aria-labelledby={titleId}
    >
      <div className="kl-drawer__head">
        <h2 id={titleId} className="kl-drawer__title">
          {title}
        </h2>
        <IconButton icon="x" label={closeLabel} variant="ghost" onClick={onClose} />
      </div>
      <div className="kl-drawer__body">{children}</div>
      {footer && <div className="kl-drawer__foot">{footer}</div>}
    </div>
  );
  return inline ? (
    panel
  ) : (
    <div
      className="kl-drawer-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {panel}
    </div>
  );
}
