// How the screens connect, on top of the `next` of the flow files: the other ways into and out of a
// screen, the Back and Close actions, and which screens are states of another one. One layer of a
// frame takes one click, so two transitions of a step never share a `click`. A transition without
// `click` covers the whole frame: a scan, a scroll, or something that happens by itself.

const role = (name) => `role=button[name="${name}"s]`;
const dialog = (name) => `role=dialog >> ${role(name)}`;
const starts = (name) => `role=button[name=/^${name}/]`;
const testid = (id) => `[data-testid="${id}"]`;
const tile = (name) => `${testid('catalogue-grid')} [data-testid^="tile-"] >> text=${name}`;
const segment = (group, name) =>
  `role=group[name="${group}"] >> role=button[name=${name instanceof RegExp ? name : `"${name}"s`}]`;
const nav = (name) => `role=navigation >> ${role(name)}`;

/** `[from, to, click]`, by the full ids of the steps. */
const GO = [
  ['connexion.refuse', 'vente.ouverte', nav('Vente')],
  ['ouverture.enregistre', 'ouverture.essai', nav('Réglages')],
  ['ouverture.essai-chargement', 'ouverture.badge'],

  ['vente.ouverte', 'vente.epingles', testid('pin-edit')],
  ['vente.ouverte', 'vente.pesee-attente', tile('Pommes')],
  ['vente.ouverte', 'vente.libre', role('Montant libre')],
  ['vente.ticket-lignes', 'vente.geste', `${testid('ticket-panel')} .kl-line >> nth=0`],
  ['vente.ticket-lignes', 'vente.abandon', role('Abandonner le ticket')],
  ['vente.ticket-lignes', 'vente.remise', `${testid('ticket-panel')} >> ${role('Remise')}`],
  ['vente.ticket-lignes', 'vente.en-attente', `${testid('ticket-panel')} >> ${role('En attente')}`],
  ['vente.paiement', 'paiement.especes-recu', role('Compte juste')],
  ['vente.pesee-ajoutee', 'vente.paiement', starts('Encaisser')],

  ['paiement.especes', 'paiement.carte', segment('Mode de paiement', 'Carte')],
  ['paiement.especes', 'paiement.partiel', role('Paiement partiel')],
  ['paiement.especes', 'paiement.impression', 'role=switch[name="Imprimer le ticket"]'],
  ['paiement.valide', 'vente.ouverte'],
  ['paiement.valide-rendu', 'vente.ouverte'],

  ['retours.ticket', 'retours.duplicata', role('Imprimer un duplicata')],

  ['reception.liste', 'reception.detail', `${role('Détail')} >> nth=0`],
  ['reception.ouverte', 'reception.recherche', role('Chercher par nom')],
  ['reception.ouverte', 'reception.nouveau-off'],
  ['reception.reconnu', 'reception.lot-manquant', role('Confirmer la ligne')],
  ['reception.ligne', 'reception.bac-verser'],

  ['stock.liste', 'stock.perte', role('Enregistrer une perte : Pommes Gala')],
  ['stock.liste', 'stock.seuil', role('Réglages du stock : Riz complet')],
  ['stock.liste', 'stock.nouveau', role('Nouveau produit')],
  ['stock.liste', 'stock.bacs'],
  ['stock.nouveau', 'stock.nouveau-cree', role('Créer le produit')],

  ['etiquettes.file', 'etiquettes.pesee', segment('Sections des étiquettes', 'Pesée en rayon')],
  ['etiquettes.file', 'etiquettes.recond', segment('Sections des étiquettes', 'Reconditionner')],
  ['etiquettes.file', 'etiquettes.modele', segment('Sections des étiquettes', 'Modèles')],
  ['etiquettes.planche', 'etiquettes.imprimees'],

  ['tarification.calcul', 'tarification.file', segment('Sections du prix', /^Prix à valider/)],
  ['tarification.calcul', 'tarification.regles', segment('Sections du prix', 'Règles')],
  ['tarification.calcul', 'tarification.historique', segment('Sections du prix', 'Historique')],

  ['commandes.file', 'commandes.annuler', `${testid('order-K-4821')} >> ${role('Annuler')}`],
  ['commandes.file', 'commandes.retrait', `${testid('order-K-4823')} >> ${role('Encaisser')}`],
  ['commandes.detail', 'commandes.mdp', dialog('Réinitialiser le mot de passe du client')],
  ['commandes.retrait-pesee', 'commandes.retrait-pese', role('Ajouter au ticket')],

  ['gestion.remises', 'gestion.sacs'],
  ['gestion.remises', 'gestion.commandes', role('Commandes')],
  ['gestion.remises', 'boutique.produits', role('Boutique en ligne')],
  ['gestion.sacs', 'gestion.dynamique'],
  ['gestion.dynamique', 'gestion.dynamique-reinit', 'role=button[name=/défaut|Réinitialiser/]'],

  ['registre.lots', 'registre.impression', role('Imprimer')],
  ['registre.lots', 'registre.montante', segment('Mode de recherche', 'Recherche montante')],
  ['registre.lots', 'conformite.ecran', nav('Conformité')],
  ['registre.montante', 'registre.montante-resultat', role('Rechercher les lots')],
  ['conformite.audit', 'conformite.clotures'],
  ['conformite.cloture-faite', 'conformite.historique'],
  ['conformite.historique', 'conformite.journal'],
  ['conformite.journal', 'conformite.archives'],

  ['restauration.lecture', 'restauration.resume'],
  ['restauration.remplace', 'restauration.fin', role('Enregistrer ce choix')],

  ['synchronisation.a-jour', 'synchronisation.vente-hors-ligne', nav('Vente')],
  ['synchronisation.a-jour', 'synchronisation.dissocie', role('Dissocier')],

  ['reglages.ecran', 'reglages.sombre', 'role=switch[name="Thème sombre"]'],
  ['reglages.ecran', 'reglages.mobile'],
  ['reglages.sombre', 'reglages.ecran', 'role=switch[name="Thème sombre"]'],
  ['reglages.mobile', 'reglages.a-propos'],

  ['boutique.produits', 'boutique.bannieres-vide', role('Bannières')],
  ['boutique.produits', 'boutique.offres-vide', role('Offres')],
  ['boutique.produits', 'boutique.retrait', role('Retrait')],
  ['boutique.produits', 'boutique.apercu', role('Aperçu')],
  ['boutique.banniere', 'boutique.bannieres', role('Enregistrer la bannière')],
  ['boutique.bannieres', 'boutique.banniere-retirer', starts('Retirer la bannière')],
  ['boutique.offre', 'boutique.offres', role('Enregistrer l’offre')],
  ['boutique.offres', 'boutique.offre-retirer', starts('Retirer l’offre')],

  ['mobile.premier', 'mobile.saisi', 'role=textbox[name="Texte de configuration"]'],
  ['mobile.visee', 'mobile.saisi'],
  ['mobile.livraison', 'mobile.ligne'],
  ['mobile.ligne', 'mobile.ligne-saisie', 'role=textbox[name="N° de lot"]'],
];

const cancel = dialog('Annuler');
const close = dialog('Fermer');

/** `[from, to, click]` for Back, Close and Cancel: a step back in the prototype. */
const BACK = [
  ['installation.accueil', 'installation.vide', role('Retour à l’association')],
  ['installation.accueil-rempli', 'installation.accueil', role('Retour à l’association')],
  ['installation.base', 'installation.accueil-rempli', role('Retour à l’association')],
  ['installation.supprimer', 'installation.existant', dialog('Garder les données existantes')],
  ['connexion.confirmation', 'connexion.pin-saisi', role('Modifier le code')],
  ['ouverture.essai-confirmation', 'ouverture.essai', cancel],

  ['vente.epingles', 'vente.ouverte', testid('pin-edit')],
  ['vente.paiement', 'vente.ticket-lignes', role('Retour au ticket')],
  ['vente.rupture', 'vente.ticket', cancel],
  ['vente.abandon', 'vente.ticket-lignes', cancel],
  ['vente.pesee-attente', 'vente.ouverte', role('Fermer la pesée')],
  ['vente.pesee', 'vente.ouverte', role('Fermer la pesée')],
  ['vente.remise-ligne', 'vente.geste', cancel],
  ['vente.remise', 'vente.ticket-lignes', cancel],
  ['vente.remise-pourcent', 'vente.remise', cancel],
  ['vente.attente-liste', 'vente.en-attente', close],
  ['vente.attente-vide', 'vente.ouverte', close],
  ['vente.attente-annuler', 'vente.attente-liste', cancel],

  ['paiement.especes', 'vente.ticket-lignes', role('Retour au ticket')],
  ['paiement.especes-recu', 'paiement.especes', role('Retour au ticket')],
  ['paiement.carte', 'paiement.especes', role('Retour au ticket')],
  ['paiement.partiel', 'paiement.especes', cancel],
  ['paiement.partiel-saisi', 'paiement.partiel', cancel],

  ['retours.duplicata', 'retours.ticket'],

  ['reception.detail', 'reception.liste', close],
  ['reception.ouverte', 'reception.liste', role('Retour aux réceptions')],
  ['reception.reconnu', 'reception.ouverte', role('Annuler')],
  ['reception.complete', 'reception.reconnu', role('Annuler')],
  ['reception.recherche', 'reception.ouverte', role('Fermer')],
  ['reception.nouveau-off', 'reception.ouverte', role('Annuler')],

  ['stock.perte', 'stock.liste', cancel],
  ['stock.perte-saisie', 'stock.perte', cancel],
  ['stock.seuil', 'stock.liste', cancel],
  ['stock.nouveau', 'stock.liste', role('Annuler')],
  ['stock.remplir', 'stock.bacs', cancel],

  ['prix.saisie', 'prix.liste', role('Annuler')],
  ['etiquettes.historique', 'etiquettes.imprimees', close],
  ['tarification.ajuste', 'tarification.file', role('Annuler')],

  ['commandes.detail', 'commandes.file', close],
  ['commandes.annuler', 'commandes.file', dialog('Garder la commande')],
  ['commandes.mdp', 'commandes.detail', cancel],
  ['commandes.mdp-temporaire', 'commandes.detail', close],
  ['commandes.retrait-pesee', 'commandes.retrait', role('Fermer la pesée')],
  ['commandes.retrait-ticket-ouvert', 'commandes.file', cancel],

  ['gestion.remise-nouvelle', 'gestion.remises', role('Annuler')],
  ['gestion.dynamique-reinit', 'gestion.dynamique', cancel],
  ['cloture.confirmation', 'cloture.comptees', cancel],
  ['registre.lot', 'registre.lots', dialog('Fermer le lot')],
  ['registre.impression', 'registre.lots'],
  ['conformite.creer-cle', 'conformite.sans-cle', cancel],
  ['conformite.cloturer', 'conformite.clotures', cancel],
  ['conformite.z-detail', 'conformite.historique', close],
  ['restauration.formulaire', 'restauration.entree', role('Retour à l’association normale')],

  ['reglages.nouveau', 'reglages.ecran', role('Annuler')],
  ['reglages.code', 'reglages.ecran', role('Annuler')],

  ['boutique.fiche', 'boutique.publie', role('Fermer')],
  ['boutique.banniere', 'boutique.bannieres-vide', role('Annuler')],
  ['boutique.banniere-retirer', 'boutique.bannieres', cancel],
  ['boutique.offre', 'boutique.offres-vide', role('Annuler')],
  ['boutique.offre-retirer', 'boutique.offres', cancel],

  ['mobile.visee', 'mobile.camera', role('Arrêter la caméra')],
  ['mobile.livraison', 'mobile.reception', role('Retour aux réceptions')],
  ['mobile.ligne', 'mobile.livraison', role('Annuler')],
];

/** Empty, loading, error and variant screens: `[step, the screen it is a state of]`. */
const STATES = [
  ['installation.chargement', 'installation.vide'],
  ['connexion.refuse', 'connexion.equipe-choix'],
  ['vente.vide', 'vente.ouverte'],
  ['vente.bloquee', 'vente.ouverte'],
  ['vente.interrompu', 'vente.ouverte'],
  ['vente.recupere', 'vente.ticket'],
  ['prix.vide', 'prix.liste'],
  ['prix.etiquettes', 'prix.liste'],
  ['reception.vide', 'reception.liste'],
  ['reception.bac-vide', 'reception.bac-verser'],
  ['stock.vide', 'stock.liste'],
  ['etiquettes.vide', 'etiquettes.file'],
  ['commandes.vide', 'commandes.nouvelles'],
  ['gestion.regles', 'gestion.remises'],
  ['reglages.essai-charge', 'reglages.ecran'],
  ['reglages.panne', 'reglages.ecran'],
  ['mobile.premier', 'mobile.camera'],
];

/** Transitions of the flow files that these replace. */
const REPLACED = new Map([
  [
    'restauration.formulaire',
    [{ stepId: 'restauration.lecture', click: role('Associer cet appareil') }],
  ],
  ['mobile.visee', []],
]);

const transition = ([, stepId, click], back) => ({
  stepId,
  ...(click ? { click } : {}),
  ...(back ? { back: true } : {}),
});

/** The steps of the whole till with their links; `next` is a list, `variantOf` is set. */
export function link(steps) {
  const ids = new Set(steps.map((s) => s.id));
  for (const [from, to] of [...GO, ...BACK, ...STATES])
    for (const id of [from, to]) if (!ids.has(id)) throw new Error(`links.mjs : « ${id} » inconnu`);
  const states = new Map(STATES);
  return steps.map((step) => {
    const next = [
      ...(REPLACED.get(step.id) ?? [step.next].flat().filter(Boolean)),
      ...GO.filter((t) => t[0] === step.id).map((t) => transition(t)),
      ...BACK.filter((t) => t[0] === step.id).map((t) => transition(t, true)),
    ];
    const rest = { ...step };
    delete rest.next;
    return {
      ...rest,
      ...(states.has(step.id) ? { variantOf: states.get(step.id) } : {}),
      ...(next.length ? { next } : {}),
    };
  });
}
