# Journal des modifications

Toutes les modifications notables de Kilo, par version. Format inspiré de
[Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Une version correspond à un jalon du plan
(`docs/plans/milestones.md`). Les décisions provisoires sont signalées par **Décision provisoire** : elles
décrivent le comportement en vigueur, en attente de validation (`docs/plans/post-mvp-checklist.md`).

## [0.6.0] - 2026-12-16

Première version publique, pour le pilote dans deux magasins.

### Ajouté

- Téléchargements sur la page de version GitHub : installateur Windows, paquet web, APK Android de débogage, build
  simulateur iOS, paquet serveur autonome et fichier `SHA256SUMS`.
- Serveur packagé : le dossier `kilo-server-0.6.0` se lance avec Node.js 22, sans dépôt ni `pnpm`
  (`start.sh` ou `start.cmd`).
- Réglages « À propos » : version, canal « pilote », date et commit du build, avis de build non signé et lien vers les
  notes de version.
- Chargement d'un jeu d'essai : fenêtre bloquante avec barre de progression ; l'application ignore les clics et les
  touches jusqu'à la fin du chargement.
- Installateur : boutons de copie avec l'icône dédiée.
- Publication automatique à chaque étiquette `v*` : checks, tests e2e, builds, paquet serveur vérifié au démarrage,
  puis page de version GitHub.
- CI : les services de test PostgreSQL passent par un miroir, pour ne plus dépendre de la limite de téléchargements
  anonymes de Docker Hub.

### Corrigé

- Restauration : refus explicite lorsque le compte de l'application n'est pas utilisable, au lieu d'un repli
  silencieux sur `kilo_app`.
- Installateur : la vérification du rôle échoue désormais en cas de doute (fermé par défaut).
- Le serveur n'est plus à construire depuis le dépôt : le paquet serveur est fourni (M5-7 traité).

### Décisions provisoires

- **M6-1, builds non signés.** Windows : avertissement SmartScreen (« Informations complémentaires », puis
  « Exécuter quand même »). Android : APK de débogage, installation depuis des « sources inconnues ». iOS : build
  simulateur seulement, pas d'installation sur appareil.
- **M6-2, mises à jour manuelles.** Pas de mise à jour automatique de l'application ni du serveur : télécharger la
  nouvelle version depuis la page de version.
- **M6-3, paquet web et HTTPS.** Ouverte depuis un autre poste, l'application web exige HTTPS (ou `localhost`), sinon la
  caisse ne peut pas enregistrer de vente. Pour les caisses, utiliser l'application Windows (voir le guide d'installation).
- **F1 à F16, non certifié.** Clôtures, signatures, clés, archives et duplicata suivent les règles en vigueur décrites
  dans `docs/plans/post-mvp-checklist.md`. Aucune certification NF525 ni attestation n'est acquise.

## [0.5.0] - 2026-12-16

Préparation du pilote : installation du serveur, sauvegarde et restauration, jeux d'essai.

### Ajouté

- Installateur guidé du serveur dans l'application : sept étapes, avec les comptes recommandés `kilo_owner` (schéma)
  et `kilo_app` (usage courant, ajouts seulement), ou une installation personnalisée.
- Le serveur démarre toujours ; sans base configurée, il passe en mode installation et affiche un code d'installation
  à usage unique. Il bascule sur PostgreSQL sans redémarrage.
- Sauvegarde (`backup`) et restauration (`restore`) du serveur : un fichier unique avec somme de contrôle. La
  restauration n'a lieu que dans une base vide et vérifie la chaîne de chaque magasin.
- Restauration de ce poste depuis la sauvegarde : appairage, téléchargement du magasin avec progression, vérification
  de la chaîne, enregistrement de la caisse remplacée dans le journal technique.
- Jeux d'essai : magasins synthétiques (épicerie de vrac, primeur) chargeables dans un magasin vide, marqués
  « Magasin d'essai ».
- Guide d'installation et runbook du pilote (`docs/pilot/`).
- Serveur : réponses aux origines de l'application (CORS), avec jeton d'accès.

### Corrigé

- Un scan juste après le redessin de l'écran de vente pouvait être perdu.
- Installateur : les droits étaient appliqués à la mauvaise base ; la sauvegarde fonctionne avec les comptes
  recommandés ; la commande de démarrage fonctionne sous Windows.

### Décisions provisoires

- **M5-1, poste restauré.** Il devient une nouvelle caisse, avec sa propre clé ; l'ancienne caisse est marquée remplacée.
- **M5-2, installation.** Code d'installation affiché dans la console ; secrets montrés une seule fois ; fichier de
  configuration non chiffré.
- **M5-3, sauvegardes.** Non chiffrées par Kilo, hors site et conservation à la charge de l'exploitant.
- **M5-4 et M5-8, magasin d'essai.** Chargement seulement sur magasin vide, inscrit au journal ; les PIN de démonstration
  sont publics et doivent être changés avant tout usage réel.
- **M5-5, conservation.** Durée non fixée ; rien n'est supprimé.
- **F1 à F16, non certifié** (voir la version 0.6.0).

## [0.4.0] - 2026-12-16

Caisse dynamique et conformité (registre signé, clôtures, archives, audit).

### Ajouté

- Caisse dynamique : 12 à 18 tuiles calculées sur les 14 derniers jours de ventes, les réceptions récentes et les dates
  limites proches, avec une raison (« Top ventes », « Nouvel arrivage », « À écouler »). La grille ne bouge pas pendant
  un ticket ouvert, et un produit en rupture n'occupe jamais une tuile. Réglages « Caisse dynamique » pour le gérant.
- Chaque caisse a sa propre clé de signature, qui ne peut pas être exportée, et signe tickets, remboursements et
  clôtures. Les grands totaux perpétuels sont portés sur chaque document.
- Clôtures : Z quotidien à toute heure, clôtures mensuelle et annuelle signées (écran Conformité), refusées tant que la
  période n'est pas terminée.
- Tickets : code de signature, version du logiciel et mentions légales ; duplicata numéroté « DUPLICATA n° k ».
- Journal technique (JET) : connexions, codes erronés (sans le code), clôtures, exports, archives, réglages,
  erreurs, audits et remplacements de clé.
- Audit de la chaîne, sur la caisse et sur le serveur, et vérification hors ligne d'une archive
  (`verify-archive`, codes de sortie 0, 1, 2 et 3).
- Archive mensuelle signée par caisse, construite par le serveur.
- Caisse bloquée (« Caisse bloquée : clé de signature indisponible ») tant qu'aucune clé n'est disponible ; le
  remplacement de clé est journalisé.
- Nom du magasin obligatoire avant toute vente ; mentions légales proposées par défaut et modifiables.
- Étiquettes à remplacer après un changement de prix ; une étiquette de pesée périmée est facturée au prix actuel.

### Décisions provisoires

- **F1, clôtures.** Règles d'année civile et de clôture de mois, en attente de validation.
- **F4, remplacement de clé.** Un gérant, une confirmation, journalisé.
- **F6, archives.** Clé privée du serveur stockée sans chiffrement dans PostgreSQL, sans rotation ; rien n'est supprimé.
- **F11, étiquette périmée.** Prix actuel appliqué, avec un avertissement au caissier.
- **F12, installation du magasin.** Seul le nom du magasin bloque les ventes.
- **F1 à F16, non certifié** (voir la version 0.6.0).

## [0.3.1] - 2026-12-15

Tarification et étiquettes. Ce jalon n'a pas été publié séparément : il suit la version 0.3.0 du plan.

### Ajouté

- Moteur de prix : coût depuis le colis (prix HT, quantité nette, perte, taux d'approche), prix arrondi au pas du
  magasin (0,05 € ou 0,10 €) vers le haut, marge réelle après arrondi, prix minimum (plancher).
- Règles de prix : produit, puis catégorie, puis magasin ; réglage par défaut 30 % de marge cible et 20 % de plancher.
- Écran Prix pour le gérant : calculateur de colis, file « Prix à valider », éditeur de règles, historique des coûts
  et des prix, marge réelle hebdomadaire.
- Propositions, jamais de changement automatique : une hausse de coût de plus de 3 % ou un produit sans prix crée une
  proposition à valider, ajuster ou ignorer.
- Étiquettes : file d'impression unique (rayon, bac, pesée, reconditionnement), « Tout imprimer », trois modèles
  modifiables avec aperçu.
- Étiquette figée : chaque impression enregistre le prix et le contenu exact ; une réimpression reste identique après un
  changement de prix.
- Étiquettes déclenchées par une validation de prix, une réception et un remplissage de bac.

### Décisions provisoires

- Aucune décision fiscale propre à ce jalon. Les décisions restant en vigueur sont listées à partir de la version 0.4.0.

## [0.3.0] - 2026-12-15

Caisse : vente, retours, clôture Z, synchronisation hors ligne.

### Ajouté

- Vente à la pièce, au poids (balance), à la quantité, au montant libre et depuis une étiquette pesée (prix ou poids
  dans le code-barres), avec tare.
- Tickets : numérotation continue par caisse, date et heure (Paris), TVA par taux, mentions légales ; paiement en
  espèces avec rendu de monnaie, carte, chèque ou mixte.
- Remises par ligne et par ticket, tickets en attente, montants libres ; un ticket perdu est enregistré comme abandonné.
- Stock : sortie FEFO (dates limites les plus proches en premier) ; les bacs sortent du dernier remplissage.
- Retours par ligne et par quantité, réintégration au stock facultative.
- Clôture Z : compte de caisse avec écart, totaux par mode de paiement et par taux de TVA ; clôture en retard possible.
- Serveur PostgreSQL : table d'événements en ajout seul (déclencheurs), migrations au démarrage, révocation d'une caisse.
- Hors ligne : toute vente fonctionne sans réseau et se synchronise une seule fois à la reconnexion.

### Décisions provisoires

- Aucune décision fiscale propre à ce jalon. Les décisions restant en vigueur sont listées à partir de la version 0.4.0.

## [0.2.0] - 2026-12-15

Réception et registre de traçabilité, utilisateurs, synchronisation.

### Ajouté

- Réception : lecture des codes GS1 et EAN, rapprochement avec les produits (alias, GTIN fournisseur, Open Food Facts,
  nom, création). Un colis emballé ne peut pas être validé sans lot et sans DLC ou DDM.
- Lots et bacs : mouvements de stock enregistrés en événements ; prix d'achat à 4 décimales.
- Registre de traçabilité : remontée d'un lot jusqu'à ses ventes, export CSV, alertes DLC.
- Utilisateurs : connexion par code PIN (6 à 8 chiffres ; les codes à 4 chiffres existants restent valides) et trois
  rôles : caissier, réceptionnaire, gérant.
- Synchronisation hors ligne, appairage des caisses par code à usage unique, chaîne de hachage vérifiée par le
  serveur.

### Décisions provisoires

- Aucune décision fiscale propre à ce jalon. Le serveur ne conservait ses données qu'en mémoire jusqu'à la version 0.3.0.

## [0.1.0] - 2026-12-15

Fondations.

### Ajouté

- Monorepo pnpm : noyau de règles (montants en micro-euros, quantités, chaîne de hachage), base d'événements, shell de
  l'application, serveur de synchronisation de départ, référence de calcul en Python avec cas de référence.
- Bibliothèque de composants (design system) et Storybook, accessible à `/storybook/` dans le paquet web.
- Intégration continue : lint, typecheck, tests unitaires, tests Python, tests e2e, et builds Windows, web, Android
  et iOS sur la branche principale.

### Décisions provisoires

- Aucune. Les builds ne sont pas signés (voir la version 0.6.0).
