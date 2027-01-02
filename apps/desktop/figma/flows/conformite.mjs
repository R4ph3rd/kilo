/* global window */
// Compliance: signing key, chain audit, period closures, Z history, technical journal, archives.
import { at, click, dialog, route, synced, till } from '../lib/app.mjs';
import { envOf, NOW } from '../lib/env.mjs';
import { json } from '../lib/mocks.mjs';
import { flow, then } from './common.mjs';

const ARCHIVES = [
  {
    month: '2026-05',
    deviceId: 'caisse-01',
    eventCount: 412,
    createdAt: '2026-06-01T02:00:00.000Z',
    manifestSignature: 'sig-may',
  },
  {
    month: '2026-04',
    deviceId: 'caisse-01',
    eventCount: 386,
    createdAt: '2026-05-01T02:00:00.000Z',
    manifestSignature: 'sig-april',
  },
];
const archives = (mode) => (p) =>
  envOf(p).sync.on(
    (url) => url.pathname.includes('/archives'),
    (r, url) => {
      if (mode === 'offline') return r.abort();
      if (mode === 'forbidden') return json(r, { error: 'forbidden' }, 403);
      if (url.pathname.endsWith('/archives'))
        return json(r, { archives: mode === 'none' ? [] : ARCHIVES });
      return r.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*' },
        body: '{"type":"manifest"}\n',
      });
    },
  );

const compliance =
  (opts = {}, mode = 'list') =>
  async (page, ctx) => {
    await till(page, ctx, { to: null, ...opts });
    archives(mode)(page);
    await route(page, 'compliance');
    // Without a signing key or data, the till still has events to send.
    await synced(page);
  };
const full = compliance();
const audit = (p) => p.getByTestId('audit-panel');
/** The clock was set back once: the audit then has something to flag, with its technical detail. */
const clockSetBack = then(
  (page, ctx) => till(page, ctx, { to: null }),
  async (p) => {
    await at(p, '2026-06-01T08:00:00+02:00');
    await p.evaluate(() =>
      window.__kiloTest.kilo.setSetting('store.receiptFooter', 'À bientôt au marché'),
    );
    await at(p, NOW);
    archives('list')(p);
    await synced(p);
    await route(p, 'compliance');
  },
);
const auditWarning = then(clockSetBack, async (p) => {
  await audit(p).getByRole('button', { name: 'Lancer l’audit' }).click();
  await p.getByTestId('audit-list').waitFor();
  // The audit is written to the journal.
  await synced(p);
});
const runAudit = then(full, async (p) => {
  await audit(p).getByRole('button', { name: 'Lancer l’audit' }).click();
  await p.getByTestId('audit-list').waitFor();
  // The audit is written to the journal.
  await synced(p);
});
const closures = (p) => p.getByTestId('closures-panel');
const closeMonth = async (p) =>
  closures(p)
    .getByRole('button', { name: /^Clôturer le mois/ })
    .first()
    .click();
const history = (p) => p.getByTestId('closure-history');
const journal = (p) => p.getByTestId('tech-journal');
const arch = (p) => p.getByTestId('archives-panel');
const noKey = compliance({ data: 'none', flags: { noSigner: true } });
const askKey = then(noKey, (p) => click(p, 'Créer une nouvelle clé de signature'));

const C = 'features/compliance/ComplianceScreen.tsx';
const A = 'features/compliance/AuditPanel.tsx';
const P = 'features/compliance/ClosuresPanel.tsx';
const H = 'features/compliance/ClosureHistory.tsx';
const J = 'features/compliance/TechJournal.tsx';
const R = 'features/compliance/ArchivesPanel.tsx, features/compliance/archives.ts';

export default flow('conformite', 'Conformité', C, (add) => {
  add('ecran', 'Conformité', 'clé enregistrée', full, {
    section: 'Clé et audit',
    dark: true,
    next: { stepId: 'audit', click: 'role=button[name="Lancer l’audit"]' },
  });
  add('audit', 'Conformité', 'audit de la chaîne conforme', runAudit, {
    source: A,
    reveal: '[data-testid="audit-panel"]',
  });
  add('audit-alerte', 'Conformité', 'point à vérifier (horloge reculée)', auditWarning, {
    source: A,
    variantOf: 'audit',
    reveal: '[data-testid="audit-panel"]',
  });
  add(
    'audit-detail',
    'Conformité',
    'détail technique d’un contrôle',
    then(auditWarning, async (p) => p.locator('[data-testid^="audit-tech-"]').first().click()),
    { source: A, variantOf: 'audit', reveal: '[data-testid="audit-technical"]' },
  );
  add('sans-cle', 'Conformité', 'clé de signature manquante', noKey, { variantOf: 'ecran' });
  add('creer-cle', 'Conformité', 'création d’une clé (dialogue, décision provisoire)', askKey, {
    source: `${C}, features/Provisional.tsx`,
    variantOf: 'ecran',
  });
  add(
    'cle-echec',
    'Conformité',
    'création de clé en échec',
    then(askKey, async (p) => dialog(p).getByRole('button').last().click(), synced),
    { variantOf: 'ecran' },
  );

  add('clotures', 'Conformité', 'périodes à clôturer (décision provisoire)', full, {
    section: 'Clôtures de période',
    source: P,
    reveal: '[data-testid="closures-panel"]',
    next: { stepId: 'cloturer', click: 'role=button[name=/^Clôturer le mois/] >> nth=0' },
  });
  add('cloturer', 'Conformité', 'clôture du mois (dialogue)', then(full, closeMonth), {
    source: P,
    next: {
      stepId: 'cloture-faite',
      click: 'role=dialog >> role=button[name=/^Clôturer le mois/]',
    },
  });
  add(
    'cloture-faite',
    'Conformité',
    'mois clôturé',
    then(
      full,
      closeMonth,
      async (p) =>
        dialog(p)
          .getByRole('button', { name: /^Clôturer le mois/ })
          .click(),
      async (p) => p.getByRole('dialog').waitFor({ state: 'hidden' }),
      synced,
    ),
    { source: P, reveal: '[data-testid="closures-panel"]' },
  );
  add(
    'clotures-aucune',
    'Conformité',
    'aucune période terminée à clôturer',
    compliance({ data: 'none' }),
    { source: P, variantOf: 'clotures', reveal: '[data-testid="closures-panel"]' },
  );

  add('historique', 'Conformité', 'historique des clôtures', full, {
    section: 'Historique et journal',
    source: H,
    reveal: '[data-testid="closure-history"]',
    next: { stepId: 'z-detail', click: '[data-testid="closure-history"] >> role=button >> nth=0' },
  });
  add('historique-vide', 'Conformité', 'aucune clôture', compliance({ data: 'none' }), {
    source: H,
    variantOf: 'historique',
    reveal: '[data-testid="closure-history"]',
  });
  add(
    'z-detail',
    'Conformité',
    'détail d’un Z (dialogue)',
    then(
      full,
      async (p) =>
        history(p)
          .getByRole('button', { name: /^Détail/ })
          .first()
          .click(),
      async (p) => p.getByTestId('z-details').waitFor(),
    ),
    { source: H },
  );
  add('journal', 'Conformité', 'journal technique', full, {
    source: J,
    reveal: '[data-testid="tech-journal"]',
  });
  add(
    'journal-vide',
    'Conformité',
    'aucune entrée sur la période',
    then(full, async (p) => journal(p).getByLabel(/^Du/).fill('2027-01-01')),
    { source: J, variantOf: 'journal', reveal: '[data-testid="tech-journal"]' },
  );

  add('archives', 'Conformité', 'archives mensuelles (décision provisoire)', full, {
    section: 'Archives',
    source: R,
    reveal: '[data-testid="archives-panel"]',
    next: { stepId: 'archive-telechargee', click: 'role=button[name=/^Télécharger/] >> nth=0' },
  });
  add(
    'archive-telechargee',
    'Conformité',
    'archive téléchargée',
    then(
      full,
      async (p) =>
        arch(p)
          .getByRole('button', { name: /^Télécharger/ })
          .first()
          .click(),
      async (p) => p.getByText(/téléchargée\./).waitFor(),
      synced,
    ),
    { source: R, reveal: '[data-testid="archives-panel"]' },
  );
  add('archives-vide', 'Conformité', 'aucune archive', compliance({}, 'none'), {
    source: R,
    variantOf: 'archives',
    reveal: '[data-testid="archives-panel"]',
  });
  add('archives-hors-ligne', 'Conformité', 'archives hors ligne', compliance({}, 'offline'), {
    source: R,
    variantOf: 'archives',
    reveal: '[data-testid="archives-panel"]',
  });
  add('archives-refus', 'Conformité', 'accès aux archives refusé', compliance({}, 'forbidden'), {
    source: R,
    variantOf: 'archives',
    reveal: '[data-testid="archives-panel"]',
  });
});
