// Ported from shadcn/ui `badge` (new-york, MIT). See README.md.
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from './cn';

export const badgeVariants = cva('kl-badge', {
  variants: {
    tone: {
      neutral: 'kl-tone-neutral',
      leaf: 'kl-tone-leaf',
      blush: 'kl-tone-blush',
      lilac: 'kl-tone-lilac',
      citrus: 'kl-tone-citrus',
      amber: 'kl-tone-amber',
      info: 'kl-tone-info',
      danger: 'kl-tone-danger',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export interface UiBadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  asChild?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, UiBadgeProps>(function Badge(
  { asChild, tone, className, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'span';
  return <Comp ref={ref} className={cn(badgeVariants({ tone }), className)} {...props} />;
});
