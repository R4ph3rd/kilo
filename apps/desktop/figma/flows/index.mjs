import installation from './installation.mjs';
import connexion from './connexion.mjs';
import ouverture from './ouverture.mjs';
import vente from './vente.mjs';
import paiement from './paiement.mjs';
import retours from './retours.mjs';
import prix from './prix.mjs';
import reception from './reception.mjs';
import stock from './stock.mjs';
import etiquettes from './etiquettes.mjs';
import tarification from './tarification.mjs';
import commandes from './commandes.mjs';
import gestion from './gestion.mjs';
import boutique from './boutique.mjs';
import cloture from './cloture.mjs';
import registre from './registre.mjs';
import conformite from './conformite.mjs';
import restauration from './restauration.mjs';
import synchronisation from './synchronisation.mjs';
import reglages from './reglages.mjs';
import mobile from './mobile.mjs';

/** Register and compliance share one flow: 20 flows keep the till on pages 10 to 29. */
const traceability = {
  id: 'conformite',
  title: 'Registre et conformité',
  steps: [...registre.steps, ...conformite.steps],
};

/** In the order of a store day. */
export const FLOWS = [
  installation,
  connexion,
  ouverture,
  vente,
  paiement,
  retours,
  prix,
  reception,
  stock,
  etiquettes,
  tarification,
  commandes,
  gestion,
  cloture,
  traceability,
  restauration,
  synchronisation,
  reglages,
  boutique,
  mobile,
];
