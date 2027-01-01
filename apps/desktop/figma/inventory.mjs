/* global console */
// Writes docs/design-system/screens/desktop.md (in French) from the scenarios, so the inventory and
// the Figma frames cannot drift apart. `node apps/desktop/figma/inventory.mjs`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { flows } from './scenarios.mjs';

const OUT = resolve(import.meta.dirname, '../../../docs/design-system/screens/desktop.md');
const two = (n) => String(n).padStart(2, '0');
const LABEL = { Till: 'Caisse', Tablet: 'Tablette', Mobile: 'Mobile' };
const size = (v) => `${LABEL[v.name]} ${v.width} × ${v.height}`;
/** Without the invisible characters that keep columns apart in Figma. */
const plain = (title) => title.replaceAll('\u200b', '');

/** Main steps in order, each with the state variations that hang from it. */
function grouped(steps) {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const root = (s) => (s.variantOf ? root(byId.get(s.variantOf)) : s);
  const groups = new Map(
    steps.filter((s) => !s.variantOf).map((s) => [s.id, { main: s, variants: [] }]),
  );
  for (const s of steps.filter((x) => x.variantOf)) groups.get(root(s).id).variants.push(s);
  return [...groups.values()];
}

const sources = (s) =>
  s.source
    .split(',')
    .map((f) => `\`${f.trim()}\``)
    .join(', ');
const meta = (s) =>
  [s.viewports.map(size).join(' et '), ...(s.dark ? ['clair et sombre'] : []), sources(s)].join(
    ' · ',
  );

const states = flows.reduce((a, f) => a + f.steps.length, 0);
const mains = flows.reduce((a, f) => a + grouped(f.steps).length, 0);
const frames = flows
  .flatMap((f) => f.steps)
  .reduce((a, s) => a + s.viewports.length * (s.dark ? 2 : 1), 0);

const lines = [
  '# Inventaire des écrans de la caisse',
  '',
  'Fichier généré par `node apps/desktop/figma/inventory.mjs` à partir de `apps/desktop/figma/scenarios.mjs` : ne pas le modifier à la main. Les chemins des sources sont relatifs à `apps/desktop/src/`.',
  '',
  `Les parcours suivent l’ordre d’une journée au magasin. Total : ${flows.length} parcours, ${mains} étapes, ${states - mains} variantes d’état, soit ${states} états et ${frames} cadres.`,
  '',
  '- Gabarits : Caisse 1280 × 800, Tablette 1024 × 768 (écrans utilisés sur tablette), Mobile 390 × 844.',
  '- Tous les écrans sont en thème clair ; un état représentatif par écran existe aussi en thème sombre.',
  '- Horloge figée au 15/06/2026 à 09:30 (Europe/Paris), magasin de démonstration « Épicerie du Marché », serveur simulé en local, aucun accès au réseau.',
  '',
  '## Sommaire',
  '',
  '| N° | Parcours | Étapes | Variantes | Cadres |',
  '| --- | --- | --- | --- | --- |',
  ...flows.map((f, i) => {
    const m = grouped(f.steps).length;
    const n = f.steps.reduce((a, s) => a + s.viewports.length * (s.dark ? 2 : 1), 0);
    return `| ${two(i + 1)} | ${f.title} | ${m} | ${f.steps.length - m} | ${n} |`;
  }),
];

flows.forEach((flow, f) => {
  lines.push('', `## ${two(f + 1)}. ${flow.title}`);
  const groups = grouped(flow.steps);
  const number = new Map(groups.map((g, i) => [g.main.id, `${two(f + 1)}.${two(i + 1)}`]));
  let section = null;
  for (const { main, variants } of groups) {
    if (main.section !== section) {
      section = main.section;
      lines.push('', `### ${section}`);
    }
    lines.push(
      '',
      `**${number.get(main.id)} ${plain(main.title)} — ${main.state}** (\`${main.id}\`)`,
      '',
    );
    lines.push(`- ${meta(main)}`);
    if (main.next)
      lines.push(
        `- Suite : \`${main.next.click}\` vers ${number.get(main.next.stepId) ?? `\`${main.next.stepId}\``}`,
      );
    for (const v of variants)
      lines.push(`- État « ${v.state} » — ${plain(v.title)} (\`${v.id}\`) · ${meta(v)}`);
  }
});

lines.push(
  '',
  '## États non reproduits',
  '',
  'Ces états existent dans le code mais n’ont pas de cadre.',
  '',
  '| État | Source | Raison |',
  '| --- | --- | --- |',
  '| Imprimante de tickets indisponible | `features/pos/SaleScreen.tsx` | La version web n’a pas d’imprimante (`devices.printer` est nul). |',
  '| Registre envoyé à l’impression | `features/register/RegisterScreen.tsx` | L’écran est remonté quand l’impression démarre et le dialogue s’ouvre avant que ses données soient relues. |',
  '| Pesée en rayon : message de réussite | `features/labels/ShelfWeighing.tsx` | Le composant est remonté par la vue d’impression ; le message est perdu. |',
  '| Conformité : clôture de période refusée | `features/compliance/ClosuresPanel.tsx` | Le bouton n’est actif que lorsque la clôture est acceptable. |',
  '| Conformité : archives sur un appareil non associé | `features/compliance/ArchivesPanel.tsx` | Variante de texte du cadre « archives hors ligne ». |',
  '| Restauration : contrôle en cours, événements refusés, échec d’écriture du remplacement | `features/restore/RestoreScreen.tsx` | États fugaces ou qui demandent une panne de la base locale. |',
  '| Étiquettes : droit manquant | `features/labels/LabelsScreen.tsx` | La section n’est pas ouverte aux profils sans ce droit. |',
  '| Photos d’essai : envoi annulé, toutes envoyées, caisse dissociée | `features/settings/TrialPhotosSender.tsx` | Mêmes composants que les cadres « photos », textes différents. |',
  '| Jeu d’essai primeur chargé | `features/settings/TrialDatasetPanel.tsx` | Même écran que le jeu vrac chargé ; le chargement dure plusieurs minutes. |',
  '| Jeu d’essai : chargement en échec | `features/settings/TrialDatasetPanel.tsx` | Demande une panne de la base locale en cours de chargement. |',
  '',
  '## Anomalies relevées pendant l’inventaire',
  '',
  'Constatées à l’écran ; aucune n’est corrigée par cette tâche.',
  '',
  '1. Les étiquettes de bac impriment `kilo:bin:<code>` (`packages/core/src/labels/document.ts`) mais la réception ne reconnaît que `KILO-BIN:<id>` (`packages/core/src/receiving/decode.ts`).',
  '2. La réussite d’une pesée en rayon et l’impression du registre sont perturbées par le remontage de l’écran au moment d’imprimer.',
  '3. Le compteur de quantité des retours (`RefundSelector`, design system) s’affiche en ovale surdimensionné.',
  '4. À 390 px de large, la barre du haut est tronquée (nom du magasin, « Se déconnecter », état de synchronisation).',
  '5. Les champs de date natifs suivent la langue du navigateur : en Chromium sans interface en français ils affichent le format américain.',
  '6. Le chargement d’un jeu d’essai échoue (« proposition déjà traitée ») si l’horloge du poste n’avance pas.',
  '7. Deux épinglages de produits très rapprochés peuvent n’en garder qu’un : la liste écrite part de l’état affiché, pas encore relu (`features/pos/SaleScreen.tsx`).',
  '',
);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, lines.join('\n'));
console.log(`${OUT}: ${flows.length} flows, ${states} states, ${frames} frames`);
