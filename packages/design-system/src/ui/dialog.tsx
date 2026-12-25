// Ported from shadcn/ui `dialog` (new-york, MIT). See README.md.
// Differences from upstream: no Portal (the content stays in place, so it inherits the theme of its
// ancestors and tests find it in their container), no built-in overlay (the caller renders the scrim,
// which keeps its own dismiss rules) and no built-in close button.
import * as Primitive from '@radix-ui/react-dialog';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';

export const Dialog = Primitive.Root;
export const DialogTitle = Primitive.Title;

export const DialogContent = forwardRef<
  ElementRef<typeof Primitive.Content>,
  ComponentPropsWithoutRef<typeof Primitive.Content>
>(function DialogContent(props, ref) {
  // Radix traps the focus and hides the rest of the page from assistive technology, but does not set
  // aria-modal. `aria-describedby={undefined}` states there is no description element.
  return <Primitive.Content ref={ref} aria-modal="true" aria-describedby={undefined} {...props} />;
});
