import { clsx, type ClassValue } from 'clsx';

/** shadcn's `cn` without `tailwind-merge`: the classes are the design system's own, nothing to merge. */
export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
