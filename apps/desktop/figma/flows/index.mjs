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
  registre,
  conformite,
  restauration,
  synchronisation,
  reglages,
  boutique,
  mobile,
];
