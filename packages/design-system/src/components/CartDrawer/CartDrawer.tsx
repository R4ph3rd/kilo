import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx, type CommonProps } from '../../internal/cx';
import { Sheet, SheetContent, SheetOverlay, SheetTitle } from '../../ui/sheet';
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
  // Radix gives focus back to a Trigger, and there is none here: remember the opener ourselves.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && !inline) opener.current = document.activeElement as HTMLElement | null;
  }, [open, inline]);
  if (!open) return null;
  const panelClass = cx(
    'kl-drawer',
    fullScreenOnMobile && 'kl-drawer--full',
    inline && 'kl-drawer--inline',
    className,
  );
  const content = (heading: ReactNode) => (
    <>
      <div className="kl-drawer__head">
        {heading}
        <IconButton icon="x" label={closeLabel} variant="ghost" onClick={onClose} />
      </div>
      <div className="kl-drawer__body">{children}</div>
      {footer && <div className="kl-drawer__foot">{footer}</div>}
    </>
  );
  if (inline) {
    return (
      <div
        className={panelClass}
        id={id}
        data-testid={testId}
        role="dialog"
        aria-modal={false}
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onClose();
        }}
      >
        {content(
          <h2 id={titleId} className="kl-drawer__title">
            {title}
          </h2>,
        )}
      </div>
    );
  }
  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetOverlay
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <SheetContent
          className={panelClass}
          id={id}
          data-testid={testId}
          // The scrim above owns the outside click, so it closes once and only from the scrim.
          onInteractOutside={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
        >
          {content(
            <SheetTitle asChild>
              <h2 className="kl-drawer__title">{title}</h2>
            </SheetTitle>,
          )}
        </SheetContent>
      </SheetOverlay>
    </Sheet>
  );
}
