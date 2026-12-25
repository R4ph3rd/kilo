// Ported from shadcn/ui `button` (new-york, MIT). See README.md.
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from './cn';

export const buttonVariants = cva('', {
  variants: {
    variant: {
      primary: 'kl-btn--primary',
      pay: 'kl-btn--pay',
      secondary: 'kl-btn--secondary',
      ghost: 'kl-btn--ghost',
      danger: 'kl-btn--danger',
      'danger-outline': 'kl-btn--danger-outline',
    },
    size: {
      sm: 'kl-btn kl-btn--sm',
      md: 'kl-btn kl-btn--md',
      lg: 'kl-btn kl-btn--lg',
      xl: 'kl-btn kl-btn--xl',
      /** Round 48px button for a single icon (`IconButton`): no `kl-btn` hover or padding. */
      icon: 'kl-iconbtn',
    },
    block: { true: 'kl-block' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});

export interface UiButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Render the single child element (for example a link) with the button look. */
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, UiButtonProps>(function Button(
  { asChild, variant, size, block, className, type, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      ref={ref}
      type={asChild ? type : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    />
  );
});
