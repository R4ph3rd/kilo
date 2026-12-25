/** Fonts a shop site may pick (K-DSY-039). Every family ships with the package under the SIL OFL. */
export const FONT_ALLOWLIST = {
  bricolage: {
    label: 'Bricolage Grotesque',
    stack: '"Bricolage Grotesque", "Arial Narrow", system-ui, sans-serif',
    roles: ['heading'],
  },
  figtree: {
    label: 'Figtree',
    stack: '"Figtree", system-ui, sans-serif',
    roles: ['heading', 'body'],
  },
  literata: {
    label: 'Literata',
    stack: '"Literata", Georgia, serif',
    roles: ['heading', 'body'],
  },
  nunito: {
    label: 'Nunito',
    stack: '"Nunito", system-ui, sans-serif',
    roles: ['heading', 'body'],
  },
  karla: {
    label: 'Karla',
    stack: '"Karla", system-ui, sans-serif',
    roles: ['heading', 'body'],
  },
} as const;

export type FontId = keyof typeof FONT_ALLOWLIST;
export type FontRole = 'heading' | 'body';
