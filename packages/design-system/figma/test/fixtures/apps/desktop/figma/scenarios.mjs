// A fake app for the pipeline tests: same contract as apps/*/figma/scenarios.mjs.
export { start } from '../../../serve.mjs';

export const app = { id: 'till', title: 'Caisse', order: 1 };

const open = (state) => (page) => page.goto(`/vente.html?state=${state}`);

export const flows = [
  {
    id: 'vente',
    title: 'Vente',
    order: 1,
    steps: [
      {
        id: 'vide',
        title: 'Vente',
        state: 'ticket vide',
        viewports: ['Till'],
        dark: true,
        go: open('vide'),
        next: { stepId: 'paiement', click: '#pay' },
      },
      { id: 'ouvert', title: 'Vente', state: 'ticket ouvert', viewports: ['Till'], go: open('o') },
      {
        id: 'paiement',
        title: 'Paiement',
        state: 'espèces',
        viewports: ['Till', 'Tablet'],
        go: open('paiement'),
      },
    ],
  },
];
