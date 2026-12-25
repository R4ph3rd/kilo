// Ported from shadcn/ui `sheet` (new-york, MIT). See README.md.
// The side is chosen by CSS (bottom sheet on phones, right panel from md), not by a prop. The overlay
// wraps the content (Radix allows it) so the CSS can place the panel. No Portal, as in dialog.tsx.
import * as Primitive from '@radix-ui/react-dialog';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';
import { DialogContent, DialogTitle, Dialog } from './dialog';
import { cn } from './cn';

export const Sheet = Dialog;
export const SheetContent = DialogContent;
export const SheetTitle = DialogTitle;

export const SheetOverlay = forwardRef<
  ElementRef<typeof Primitive.Overlay>,
  ComponentPropsWithoutRef<typeof Primitive.Overlay>
>(function SheetOverlay({ className, ...props }, ref) {
  return <Primitive.Overlay ref={ref} className={cn('kl-drawer-scrim', className)} {...props} />;
});
