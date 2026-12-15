/** Join class names, dropping falsy entries. */
export const cx = (...a: Array<string | false | null | undefined>): string =>
  a.filter(Boolean).join(' ');

/** Optional passthrough props accepted by components that do not spread DOM attributes. Not breaking. */
export interface CommonProps {
  className?: string;
  id?: string;
  'data-testid'?: string;
}
