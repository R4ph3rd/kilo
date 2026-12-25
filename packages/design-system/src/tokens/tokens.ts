// Generated from tokens.json by scripts/gen-tokens.mjs. Do not edit by hand.
// Each name maps to the CSS custom property --<name> (type styles: --text-<name>).

export const colorTokens = [
  'bg',
  'surface',
  'surface-sunken',
  'surface-hover',
  'surface-sunken-hover',
  'surface-inverse',
  'ink',
  'ink-muted',
  'ink-inverse',
  'brand',
  'on-brand',
  'line',
  'line-strong',
  'leaf',
  'on-leaf',
  'leaf-soft',
  'leaf-ink',
  'blush',
  'on-blush',
  'blush-soft',
  'blush-ink',
  'lilac-soft',
  'lilac-ink',
  'citrus',
  'on-citrus',
  'citrus-soft',
  'citrus-ink',
  'amber-soft',
  'amber-ink',
  'info-soft',
  'info-ink',
  'danger',
  'on-danger',
  'danger-soft',
  'danger-ink',
  'focus',
  'scrim',
  'label-paper',
  'label-ink',
  'hero',
  'on-hero',
  'hero-accent',
  'hero-plate',
] as const;
export type ColorToken = (typeof colorTokens)[number];

export const spacingTokens = [
  'space-1',
  'space-2',
  'space-3',
  'space-4',
  'space-5',
  'space-6',
  'space-8',
  'space-10',
  'space-12',
  'space-16',
] as const;
export type SpacingToken = (typeof spacingTokens)[number];

export const radiusTokens = [
  'radius-xs',
  'radius-sm',
  'radius-md',
  'radius-lg',
  'radius-xl',
  'radius-pill',
] as const;
export type RadiusToken = (typeof radiusTokens)[number];

export const shadowTokens = [
  'shadow-card',
  'shadow-raised',
  'shadow-overlay',
  'shadow-plate',
] as const;
export type ShadowToken = (typeof shadowTokens)[number];

export const sizeTokens = [
  'size-touch',
  'size-touch-lg',
  'size-touch-xl',
  'size-control-sm',
  'size-tile-w',
  'size-tile-h',
  'size-ticket-w',
  'size-camera-ratio',
  'size-card-w',
  'size-offer-w',
  'size-thumb',
  'size-hero-h',
  'size-drawer-w',
  'size-sheet-h',
  'size-content-w',
  'size-aside-w',
  'size-detail-media-w',
  'size-plate-lg',
  'size-plate-md',
  'size-plate-sm',
  'size-hero-media-h',
  'size-story-media-h',
  'size-ticker-h',
  'size-logo-h',
  'size-logo-w',
  'size-fluid-hero',
  'size-fluid-hero-lg',
  'size-fluid-intro',
  'size-fluid-intro-lg',
  'size-dialog-w',
  'size-dialog-lg-w',
  'size-form-w',
  'size-field-w',
] as const;
export type SizeToken = (typeof sizeTokens)[number];

export const breakpointTokens = ['bp-sm', 'bp-md', 'bp-lg', 'bp-xl'] as const;
export type BreakpointToken = (typeof breakpointTokens)[number];

export const typeStyles = [
  'display-xl',
  'display-lg',
  'display-hero',
  'display-hero-lg',
  'title',
  'heading',
  'body-lg',
  'body',
  'label',
  'caption',
  'overline',
] as const;
export type TypeStyle = (typeof typeStyles)[number];

export type Theme = 'light' | 'dark';

/** CSS custom property reference for a token name, e.g. cssVar('space-3') -> 'var(--space-3)'. */
export const cssVar = (
  name: ColorToken | SpacingToken | RadiusToken | ShadowToken | SizeToken,
): string => `var(--${name})`;
