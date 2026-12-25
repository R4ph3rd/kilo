// Ported from shadcn/ui `card` (new-york, MIT). See README.md. `asChild` is added so a card can be an
// `article` and its title a heading.
import { Slot } from '@radix-ui/react-slot';
import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from './cn';

export interface CardPartProps extends HTMLAttributes<HTMLElement> {
  asChild?: boolean;
}

function part(base: string, name: string) {
  const Part = forwardRef<HTMLElement, CardPartProps>(function Part(
    { asChild, className, ...props },
    ref,
  ) {
    const Comp = asChild ? Slot : 'div';
    return <Comp ref={ref as never} className={cn(base, className)} {...props} />;
  });
  Part.displayName = name;
  return Part;
}

export const Card = part('kl-ui-card', 'Card');
export const CardHeader = part('kl-ui-card__header', 'CardHeader');
export const CardTitle = part('kl-ui-card__title', 'CardTitle');
export const CardDescription = part('kl-ui-card__description', 'CardDescription');
export const CardContent = part('kl-ui-card__content', 'CardContent');
export const CardFooter = part('kl-ui-card__footer', 'CardFooter');
