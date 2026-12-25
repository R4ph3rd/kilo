import type { SiteTheme } from './theme';

export type ThemePresetId = 'epicerie-vrac' | 'primeur' | 'bio-nature';

/** Ready themes a shop can start from. All pass `validateTheme`. */
export const THEME_PRESETS: Record<ThemePresetId, { label: string; theme: SiteTheme }> = {
  'epicerie-vrac': {
    label: 'Épicerie vrac',
    theme: {
      brand: '#6b3f1d',
      accent: '#f0c887',
      surfaceTint: '#faf6ee',
      radius: 'soft',
      headingFont: 'bricolage',
      bodyFont: 'karla',
    },
  },
  primeur: {
    label: 'Primeur',
    theme: {
      brand: '#7a1f4d',
      accent: '#ffd166',
      surfaceTint: '#fffaf0',
      radius: 'default',
      headingFont: 'nunito',
      bodyFont: 'figtree',
    },
  },
  'bio-nature': {
    label: 'Bio nature',
    theme: {
      brand: '#2f5233',
      accent: '#c9e0a8',
      surfaceTint: '#f6f8f0',
      radius: 'default',
      headingFont: 'literata',
      bodyFont: 'nunito',
    },
  },
};
