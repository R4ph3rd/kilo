# Journal des modifications

Toutes les modifications notables de Kilo, par version. Format inspiré de
[Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Les jalons du plan (`docs/plans/milestones.md`) sont
regroupés dans la première version publique. Les décisions provisoires sont signalées par **Décision provisoire** : elles
décrivent le comportement en vigueur, en attente de validation (`docs/plans/post-mvp-checklist.md`).

## [Unreleased] - M10 : scan fournisseur mobile et reprise GeskoPro

- Réception : scan continu par l'appareil photo des codes-barres et des QR codes fournisseurs, sur téléphone comme sur
  poste. Une lecture complète ajoute sa ligne sans confirmation, et un même code relu ajoute un colis
  (**Décision provisoire**, M10 D1 : comportement à valider).
- Réception : un code inconnu crée une fiche produit à compléter, ou se rattache à un produit existant. Un code mal
  rattaché se corrige par un nouvel événement, et les codes en double se règlent depuis la réception (gestionnaire).
- Reprise GeskoPro, depuis le gestionnaire : assistant d'import du catalogue (produits, références, fournisseurs), du
  stock d'ouverture et de l'historique des ventes. Un aperçu sans écriture précède chaque import, et l'import
  n'écrit rien avant confirmation.
- Stock d'ouverture : un produit emballé sans lot ni DLC ou DDM reste dans la liste « à compléter » et n'a pas de
  stock tant que ces données ne sont pas saisies (**Décision provisoire**, M10-2).
- Réception sur deux appareils hors ligne : le logiciel repère chaque cas (ligne sans lot après validation, livraison
  validée sur deux appareils, ligne modifiée sur deux appareils, stock d'ouverture complété sur deux appareils). Il ne
  corrige, ne retire et ne fusionne rien de lui-même. Les avertissements s'affichent dans la livraison, dans la liste des
  livraisons et dans le résumé de Gestion. Une personne clôt chaque cas par une note, enregistrée dans le journal
  (« C’est réglé »). Un surplus en stock se retire avec « Enregistrer une perte » : il compte alors comme une perte
  (**Décision provisoire**, M10-18).
- Dates : une date qui n'existe pas est refusée à la saisie de réception et dans l'import GeskoPro (code
  `bad_expiry_date`).
- Ventes GeskoPro : un fichier choisi deux fois n'est compté qu'une fois. Un même jour présent dans deux fichiers, ou
  déjà enregistré sous une autre provenance, est écarté tant qu'on n'a pas choisi quoi faire. Les lignes qu'un
  guillemet non fermé avale sont signalées avec leur nombre.
- Historique des ventes importé : séparé des tickets. Il n'entre ni dans la numérotation, ni dans les signatures, les
  Z, les clôtures ni les totaux généraux (**Décision provisoire**, M10-1 et M10-10). Les archives NF525 de l'ancienne
  caisse sont à conserver par le magasin.
- Interface : un appareil dont l'application est trop ancienne pour les données du magasin affiche « Mise à jour
  nécessaire ». Cet état ne bloque aucune vente et ne déplace jamais les tuiles de vente.
- Mise à jour, dans cet ordre : d'abord le serveur, ensuite chaque appareil (caisse et téléphones), et seulement après
  l'import. Un serveur ou un appareil plus ancien refuse de nouveaux types d'événements (liste : M10-6).
- Import : à lancer sur un seul appareil de bureau, recommandé mais non imposé par le logiciel (M10-10). Importer le
  catalogue avant les ventes.
- Import : garder le nom de source proposé par défaut. Importer à nouveau les mêmes fichiers sous un autre nom double le
  stock d'attente. Pour les ventes, un jour déjà enregistré sous une autre provenance attend un choix avant d'être ajouté
  (M10-15).
- Non vérifié : aucun téléphone réel et aucun fichier GeskoPro réel n'ont encore été testés. La caméra dans les coques
  Tauri, Android et iOS, et la lecture de vrais colis restent à vérifier (M10-3, M10-4, M10-13).

## [0.1.2] - 2026-12-30 - Storybook et plugin Figma

- Serveur : le design system (Storybook) est consultable à l'adresse `/storybook/`, en lecture seule et sans
  authentification. La variable `KILO_STORYBOOK=0` le masque (elle est aussi transmise par le kit Docker Compose).
- Design system dans Figma : un plugin construit un fichier Figma modifiable (variables, styles, composants avec
  variantes). Voir `docs/design-system/FIGMA.md`.
- Nouvelle archive `kilo-figma-plugin-0.1.2.zip` sur chaque version publiée, pour installer le plugin sans
  télécharger tout le dépôt.
- Interface : les champs et les cases à cocher désactivés ont un aspect enfoncé et atténué, distinct des champs
  actifs.
- Serveur : avec une valeur non reconnue dans `KILO_STORYBOOK`, `KILO_HOSTED`, `KILO_PII_RETENTION_MONTHS` ou
  `KILO_ORDER_TOKEN_SECRET`, le serveur ne démarre pas et affiche un message en français qui nomme la variable.
- Serveur : avec une adresse de base de données invalide ou une base injoignable, le serveur ne démarre pas et le
  message indique la cause (utilisateur ou mot de passe refusé, base de données inexistante, serveur injoignable). Le
  mot de passe n'est jamais affiché.

## [0.1.1] - 2026-12-27 - Hébergement Hostinger + Neon

- Serveur : le paquet s'installe avec npm, comme le font les hébergeurs (`npm ci --omit=dev`).
- Nouvelle archive `kilo-server-0.1.1-hostinger.zip`, à déposer telle quelle chez Hostinger.
- Nouveau guide « Héberger Kilo chez Hostinger, avec la base chez Neon » (**Décision provisoire**, M9-22 : chemin non
  essayé de bout en bout, sous-traitants à déclarer au titre du RGPD).
- Serveur hébergé : avec la variable `KILO_HOSTED=1`, le serveur refuse de démarrer sans sa base de données et
  n'expose pas l'installation guidée (`/setup/*`).
- Serveur : après 10 mauvais jetons administrateur en 15 minutes depuis une même adresse, `/admin/` refuse cette adresse
  jusqu'à la fin de la période (**Décision provisoire** : ces seuils sont à valider). Derrière un proxy, définir
  `KILO_TRUST_PROXY=1`.
- La commande d'appairage `node dist/pair.js` fonctionne sous Windows et dans les dossiers dont le nom contient des
  espaces ou des accents.

## [0.1.0] - 2026-12-25 - Click & collect : commandes en ligne

- Boutique : commande en ligne avec ou sans compte, choix d'un créneau de retrait, paiement au retrait en magasin
  (**Décision provisoire** : aucun paiement en ligne, M9-2). Le récapitulatif affiche une estimation pour les produits
  en vrac, pesés au retrait.
- Boutique : page de suivi avec le numéro de commande (par exemple « K-4821 »). La commande peut être annulée tant
  qu'elle n'est pas acceptée par le magasin.
- Boutique : compte client avec historique des commandes, changement de mot de passe et suppression des données. Les
  coordonnées d'une commande sans compte sont effacées une fois la commande terminée.
- Boutique : page confidentialité provisoire (**Décision provisoire**, M9-6 : texte juridique, responsable de
  traitement et durée de conservation à valider).
- Caisse : nouvel écran « Commandes » avec les colonnes « À accepter », « En préparation » et « Prêtes », et un badge.
  On peut accepter une commande, marquer une ligne indisponible (**Décision provisoire**, M9-4 : pas de réservation de
  stock), marquer la commande prête, l'encaisser ou l'annuler.
- Caisse : au retrait, les lignes de vrac sont pesées sur la balance ou par étiquette. Le prix de la commande est
  appliqué s'il est plus bas que le prix du jour (**Décision provisoire**, M9-3 et M9-9 : traitement fiscal à confirmer).
- Caisse : un ticket de retrait interrompu peut être repris.
- Caisse : nouvel écran Gestion › « Commandes en ligne » pour l'activation, les créneaux de retrait, le délai de
  préparation et les horaires sur 24 h.
- Caisse : un responsable peut réinitialiser le mot de passe d'un client. Il n'y a pas d'envoi de courriel : la
  réinitialisation se fait au magasin (**Décision provisoire**, M9-5).
- Serveur : comptes clients avec mots de passe hachés en scrypt. Les données personnelles sont dans des tables séparées,
  hors du journal d'événements. L'effacement RGPD et la purge des données des clients sans commande depuis 24 mois sont
  réglables (**Décision provisoire**, M9-1 et M9-6).
- Serveur : les événements de commande sont chaînés et synchronisés vers la caisse. Limites de requêtes, protection
  CSRF et CORS sont en place, avec des valeurs provisoires (**Décision provisoire**, M9-8).
- Hébergement : kit `deploy/` avec l'image du serveur, un fichier compose avec PostgreSQL et HTTPS automatique (Caddy),
  et le guide `docs/pilot/hosting.md`. Le kit n'est pas encore déployé : le domaine est choisi par le magasin
  (**Décision provisoire**, M9-7).
- Release : publication avec tag, sans brouillon.
- Décisions provisoires : les décisions provisoires (fiscalité, sécurité, RGPD) sont listées dans
  `docs/plans/post-mvp-checklist.md`, lignes M9-1 à M9-21.

## [0.0.3] - 2026-12-23 - Boutique en ligne (click & collect), phase 1

- Nouveau site web « Boutique » (le paquet web `kilo-0.0.3-web.zip`, aussi servi par le serveur Kilo à l'adresse
  `http://<adresse du serveur>:<port>/boutique/` sur le réseau du magasin). Il comprend une page d'accueil avec des
  bandeaux promotionnels, les paniers et offres du moment, les favoris et les rayons, puis les pages de catégorie, la
  recherche, les pages produit et offres, un panier conservé dans le navigateur, et le choix du poids pour les produits
  en vrac, avec un prix estimé. Il fonctionne sur téléphone comme sur ordinateur.
- La boutique n'affiche que les produits publiés par le magasin, avec le prix TTC, le prix promotionnel, un niveau de
  stock « en stock / bientôt épuisé / épuisé » (jamais la quantité). Les fruits et légumes affichent une illustration
  simple sur fond transparent ; les autres produits affichent le nom du rayon sur fond coloré, sans image.
- Les boutons « Commander » et « Se connecter » affichent « Bientôt disponible ». **Décision provisoire** : la commande
  en ligne et les comptes clients arrivent dans la prochaine version.
- Caisse : nouvel écran Gestion › « Boutique en ligne ». Il permet de publier les produits, leurs descriptions et
  leurs photos (redimensionnées automatiquement), les bandeaux, les paniers et les offres en pourcentage (affichées en
  ligne seulement, non appliquées à la caisse : **Décision provisoire**), les informations de retrait, et le lien vers
  la boutique.
- Serveur : catalogue public en lecture seule (API), photos des produits, et `/boutique/` servi par le serveur et par
  Kilo Serveur. Nouveaux réglages facultatifs : `KILO_STOREFRONT_ORIGINS`, `KILO_STOREFRONT_STORE_ID` et
  `KILO_STORE_DIR`.
- Données d'essai : les magasins d'essai sont livrés avec une boutique en ligne prête à l'emploi.
- Note : le logiciel de caisse n'est plus publié en version web. Les versions Windows, Android et iOS ne changent pas.
- Boutique : page d'accueil plus vivante (grand titre, bandeau défilant, assiettes de fruits et légumes, chiffres du magasin). Aucun texte ne laisse croire qu'une commande est envoyée ou préparée : **Décision provisoire**, la commande en ligne arrive dans la prochaine version.
- Caisse : une ligne de ticket n'affiche que le nom du produit ; glisser la ligne vers la gauche fait apparaître « Remise » et « Supprimer ». Le ticket ne dépasse jamais l'écran : le total et « Encaisser » restent visibles, les lignes défilent. L'écran tient aussi en 1024×768.
- Caisse : un ticket interrompu peut être récupéré (« Récupérer le ticket ») ou ignoré ; les prix d'origine sont conservés et les lignes dont le prix a changé sont signalées. **Décision provisoire** (M8-15) : traitement fiscal à confirmer.
- Pesée : choix « Sans contenant », « Sac kraft », « Sac plastique » ; les poids des sacs se règlent dans Gestion (8 g et 3 g par défaut, **Décision provisoire**). La saisie manuelle du poids est une icône à côté de la valeur.
- Caisse : les fenêtres de détail défilent et se ferment avec Échap, un clic à côté ou la croix ; les onglets glissent ; « Nouveau produit » est le bouton principal ; l'icône d'épinglage est un crayon ; les prix manuels sont alignés.
- Gestion › Boutique en ligne : les images transparentes gardent leur transparence. Les magasins d'essai envoient leurs images de fruits et légumes au serveur après le chargement.
- Installation : « Repartir de zéro » supprime définitivement la base Kilo, ses comptes et le fichier de configuration, après avoir tapé SUPPRIMER. Les tickets et l'archive fiscale sont alors perdus : exportez-les avant. **Décision provisoire** (M8-18).
- Kilo Serveur : messages d'erreur précis quand PostgreSQL refuse le compte Kilo ou que la base est introuvable, avec un bouton « Réinstaller ».

## [0.0.2] - 2026-12-17

Corrections et ajustements issus de la revue du pilote sur la version 0.0.1 (20 remarques).

### Caisse

- Catalogue : le bouton Réglages se trouve en haut à droite, sur la ligne du titre ; il remplace le bouton « modifier les
  produits épinglés ». L'espace vide à droite du catalogue est mieux utilisé.
- Magasin d'essai uniquement : double-cliquer sur la valeur de la balance permet de saisir le poids au clavier.
  **Décision provisoire** (M7-2) : la ligne de vente indique que le poids a été saisi, et non lu sur la balance.
- Barre de recherche « Rechercher un produit » entièrement visible ; le sélecteur de nombre d'unités à côté a été retiré.
- Lignes de ticket : la quantité ressort davantage, et le compteur affiche « 1 ligne » au singulier.
- Remises nommées : des pastilles (par exemple « Anti-gaspi » −50 %, « Offre de la semaine » −10 %) apparaissent entre la
  saisie et les onglets % et montant. Elles se gèrent dans l'onglet Gestion. **Décision provisoire** (M7-3) : le libellé de la
  remise est conservé dans la vente signée ; il n'est affiché ni à la caisse ni sur le ticket.
- Les confirmations de réussite (par exemple « Prix de « Abricots » enregistré. ») s'affichent en bandeau près du bouton
  qui les a déclenchées, puis disparaissent après quelques secondes. Les erreurs bloquantes restent en bandeau.

### Gestion

- Nouvel onglet Gestion dans le menu latéral ; la section Caisse dynamique y a été déplacée.
- Gestion des remises nommées : création, modification et retrait des pastilles de remise.

### Réception et stock

- Réception : un clic sur une ligne de réception affiche les articles reçus.
- Stock : l'icône de perte représente désormais une baisse ou un écart. Le gros bouton « seuil de stock bas » est remplacé
  par une roue dentée qui ouvre les réglages du stock (seuil de stock bas et autres).
- Filtres de stock : produits sous le seuil ; filtre par DLC (périmés d'abord, puis proches de la date, puis les autres).
- Création manuelle d'une fiche produit depuis Stock, avec un lien depuis Réception.

### Prix et conformité

- Conformité : un clic sur une ligne Z affiche le détail de la clôture.
- Prix : le menu déroulant de produit et le champ de prix au kilo sont retirés ; les prix du tableau se modifient
  directement sur la ligne. Une barre de recherche est ajoutée en haut de l'écran.
- Conformité : « Clôturé en retard » est espacé et placé à côté de la date.

### Application mobile

- Réglages : un QR code de configuration permet de relier l'application iOS ou Android au magasin, pour scanner les
  commandes reçues. L'écran affiche aussi l'adresse du serveur, le code à usage unique et le texte de configuration
  (bouton « Copier le texte ») : sur iOS, où la caméra ne lit pas le QR, on colle ce texte dans l'application mobile. Un
  QR émis par un autre magasin est refusé. **Décision provisoire** (M7-1) : le QR contient l'adresse du serveur et un code d'appairage à usage
  unique, jamais un jeton permanent.
- La session mobile reste active jusqu'à la déconnexion.

### Données d'essai

- Le jeu d'essai remplit la zone dynamique de la caisse, ajoute des tickets du jour pour que la clôture journalière ait
  des données, contient un ou deux retours et des prix à valider.

### Serveur

- Application « Kilo Serveur » pour Windows et macOS, sans ligne de commande : une fenêtre affiche l'état du serveur, les
  adresses réseau, le code d'installation (avec bouton de copie) et les boutons Démarrer et Arrêter. Le serveur démarre
  tout seul à l'ouverture de la fenêtre, retient son port et s'arrête proprement à la fermeture de la fenêtre ou avec
  « Arrêter ». Il ne se lance pas à l'ouverture de session : rouvrir Kilo Serveur après chaque redémarrage de
  l'ordinateur. PostgreSQL reste
  une installation séparée, dont la fenêtre donne le lien.
- Les applications sont non signées (M6-1) : Windows SmartScreen et macOS Gatekeeper affichent un avertissement à la
  première ouverture.

### Interface

- Listes déroulantes de texte : une marge à gauche a été ajoutée, le texte n'est plus collé au bord.

### Corrections

- Une adresse saisie sous la forme `http:hôte` est normalisée en `http://hôte`.

### Décisions provisoires

- M7-1 : QR de configuration de l'application mobile (contenu et code d'appairage à usage unique, revue de sécurité
  reportée).
- M7-2 : saisie du poids au clavier, réservée au magasin d'essai.
- M7-3 : la vente signée gagne les champs optionnels `discounts[].label` et `lines[].weightSource` ; le libellé de remise
  est conservé dans la vente, sans être affiché à la caisse ni sur le ticket ; forme canonique de la signature à revoir.
- M7-4 : session de l'appareil mobile sans code PIN (le jeton de l'appareil fait foi), sans écran de révocation.
- M7-5 : Kilo Serveur non signé ; `kilo-server.json` conserve les secrets sans chiffrement ; code d'installation affiché
  dans la fenêtre et transmis en http sur le réseau local.
- M7-6 : sur iOS, pas de lecture du QR par la caméra ; le texte de configuration se colle.
- M7-7 : Kilo Serveur ne démarre pas à l'ouverture de session ; il démarre le serveur à l'ouverture de sa fenêtre.

## [0.0.1] - 2026-12-16

Première version publique, pilote. Les jalons M1 à M6 du plan n'ont jamais été publiés séparément : ils sont regroupés
ici, par domaine.

### Encaissement

- Vente à la pièce, au poids (balance), à la quantité, au montant libre et depuis une étiquette pesée (prix ou poids
  dans le code-barres), avec tare.
- Tickets : numérotation continue par caisse, date et heure (Paris), TVA par taux, mentions légales ; paiement en
  espèces avec rendu de monnaie, carte, chèque ou mixte.
- Remises par ligne et par ticket, tickets en attente, montants libres ; un ticket perdu est enregistré comme abandonné.
- Stock : sortie FEFO (dates limites les plus proches en premier) ; les bacs sortent du dernier remplissage.
- Retours par ligne et par quantité, réintégration au stock facultative.
- Clôture Z : compte de caisse avec écart, totaux par mode de paiement et par taux de TVA ; clôture en retard possible.
- Hors ligne : toute vente fonctionne sans réseau et se synchronise une seule fois à la reconnexion.
- Corrigé : un scan juste après le redessin de l'écran de vente pouvait être perdu.

### Réception et traçabilité

- Réception : lecture des codes GS1 et EAN, rapprochement avec les produits (alias, GTIN fournisseur, Open Food Facts,
  nom, création). Un colis emballé ne peut pas être validé sans lot et sans DLC ou DDM.
- Lots et bacs : mouvements de stock enregistrés en événements ; prix d'achat à 4 décimales.
- Registre de traçabilité : remontée d'un lot jusqu'à ses ventes, export CSV, alertes DLC.
- Utilisateurs : connexion par code PIN (6 à 8 chiffres ; les codes à 4 chiffres existants restent valides) et trois
  rôles : caissier, réceptionnaire, gérant.

### Prix et étiquettes

- Moteur de prix : coût depuis le colis (prix HT, quantité nette, perte, taux d'approche), prix arrondi au pas du
  magasin (0,05 € ou 0,10 €) vers le haut, marge réelle après arrondi, prix minimum (plancher).
- Règles de prix : produit, puis catégorie, puis magasin ; réglage par défaut 30 % de marge cible et 20 % de plancher.
- Écran Prix pour le gérant : calculateur de colis, file « Prix à valider », éditeur de règles, historique des coûts
  et des prix, marge réelle hebdomadaire.
- Propositions, jamais de changement automatique : une hausse de coût de plus de 3 % ou un produit sans prix crée une
  proposition à valider, ajuster ou ignorer.
- Étiquettes : file d'impression unique (rayon, bac, pesée, reconditionnement), « Tout imprimer », trois modèles
  modifiables avec aperçu ; déclenchées par une validation de prix, une réception et un remplissage de bac.
- Étiquette figée : chaque impression enregistre le prix et le contenu exact ; une réimpression reste identique après un
  changement de prix.

### Caisse dynamique et conformité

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
  (`verify-archive`, codes de sortie 0, 1, 2 et 3). Archive mensuelle signée par caisse, construite par le serveur.
- Caisse bloquée (« Caisse bloquée : clé de signature indisponible ») tant qu'aucune clé n'est disponible ; le
  remplacement de clé est journalisé.
- Nom du magasin obligatoire avant toute vente ; mentions légales proposées par défaut et modifiables.
- Étiquettes à remplacer après un changement de prix ; une étiquette de pesée périmée est facturée au prix actuel.

### Serveur et installation

- Serveur PostgreSQL : table d'événements en ajout seul (déclencheurs), migrations au démarrage, révocation d'une
  caisse, appairage des caisses par code à usage unique, chaîne de hachage vérifiée par le serveur.
- Installateur guidé du serveur dans l'application : sept étapes, avec les comptes recommandés `kilo_owner` (schéma)
  et `kilo_app` (usage courant, ajouts seulement), ou une installation personnalisée. Boutons de copie avec l'icône
  dédiée.
- Le serveur démarre toujours ; sans base configurée, il passe en mode installation et affiche un code d'installation
  à usage unique. Il bascule sur PostgreSQL sans redémarrage. Réponses aux origines de l'application (CORS), avec
  jeton d'accès.
- Serveur packagé : le dossier `kilo-server-0.0.1` se lance avec Node.js 22, sans dépôt ni `pnpm`
  (`start.sh` ou `start.cmd`).
- Réglages « À propos » : version, canal « pilote », date et commit du build, avis de build non signé et lien vers les
  notes de version.
- Guide d'installation et runbook du pilote (`docs/pilot/`).
- Corrigé : installateur, droits appliqués à la mauvaise base, sauvegarde avec les comptes recommandés, commande de
  démarrage sous Windows ; vérification du rôle fermée par défaut en cas de doute.

### Sauvegarde et restauration

- Sauvegarde (`backup`) et restauration (`restore`) du serveur : un fichier unique avec somme de contrôle. La
  restauration n'a lieu que dans une base vide et vérifie la chaîne de chaque magasin.
- Restauration de ce poste depuis la sauvegarde : appairage, téléchargement du magasin avec progression, vérification
  de la chaîne, enregistrement de la caisse remplacée dans le journal technique.
- Restauration : refus explicite lorsque le compte de l'application n'est pas utilisable, au lieu d'un repli
  silencieux sur `kilo_app`.

### Jeux d'essai

- Magasins synthétiques (épicerie de vrac, primeur) chargeables dans un magasin vide, marqués « Magasin d'essai ».
- Chargement d'un jeu d'essai : fenêtre bloquante avec barre de progression ; l'application ignore les clics et les
  touches jusqu'à la fin du chargement.

### Publication

- Téléchargements sur la page de version GitHub : installateur Windows, paquet web, APK Android de débogage, build
  simulateur iOS, paquet serveur autonome et fichier `SHA256SUMS`.
- Publication automatique à chaque étiquette `v*` : checks, tests e2e, builds, paquet serveur vérifié au démarrage,
  puis page de version GitHub.
- Fondations : monorepo pnpm, noyau de règles (montants en micro-euros, chaîne de hachage), bibliothèque de composants
  et Storybook (`/storybook/` dans le paquet web), intégration continue (lint, typecheck, tests unitaires, Python, e2e).
- CI : les services de test PostgreSQL passent par un miroir, pour ne plus dépendre de la limite de téléchargements
  anonymes de Docker Hub.

### Décisions provisoires

- **M6-1, builds non signés.** Windows : avertissement SmartScreen (« Informations complémentaires », puis
  « Exécuter quand même »). Android : APK de débogage, installation depuis des « sources inconnues ». iOS : build
  simulateur seulement, pas d'installation sur appareil.
- **M6-2, mises à jour manuelles.** Pas de mise à jour automatique de l'application ni du serveur : télécharger la
  nouvelle version depuis la page de version.
- **M6-3, paquet web et HTTPS.** Ouverte depuis un autre poste, l'application web exige HTTPS (ou `localhost`), sinon la
  caisse ne peut pas enregistrer de vente. Pour les caisses, utiliser l'application Windows (voir le guide d'installation).
- **M6-6, serveur en http sur le réseau local.** Les caisses s'appairent et se synchronisent avec le serveur en http
  clair sur le réseau du magasin : adresses privées (10.x, 172.16.x à 172.31.x, 192.168.x), lien local (169.254.x,
  fe80::/10), IPv6 ULA (fc00::/7), noms en `.local`, noms courts sans point et localhost. http vers une adresse publique
  reste refusé partout, installateur compris. À n'utiliser que sur un réseau de confiance ; HTTPS possible via un
  reverse proxy (guide d'installation).
- **M5-1, poste restauré.** Il devient une nouvelle caisse, avec sa propre clé ; l'ancienne caisse est marquée remplacée.
- **M5-2, installation.** Code d'installation affiché dans la console ; secrets montrés une seule fois ; fichier de
  configuration non chiffré.
- **M5-3, sauvegardes.** Non chiffrées par Kilo, hors site et conservation à la charge de l'exploitant.
- **M5-4 et M5-8, magasin d'essai.** Chargement seulement sur magasin vide, inscrit au journal ; les PIN de démonstration
  sont publics et doivent être changés avant tout usage réel.
- **M5-5, conservation.** Durée non fixée ; rien n'est supprimé.
- **F1, clôtures.** Règles d'année civile et de clôture de mois, en attente de validation.
- **F4, remplacement de clé.** Un gérant, une confirmation, journalisé.
- **F6, archives.** Clé privée du serveur stockée sans chiffrement dans PostgreSQL, sans rotation ; rien n'est supprimé.
- **F11, étiquette périmée.** Prix actuel appliqué, avec un avertissement au caissier.
- **F12, installation du magasin.** Seul le nom du magasin bloque les ventes.
- **F1 à F16, non certifié.** Clôtures, signatures, clés, archives et duplicata suivent les règles en vigueur décrites
  dans `docs/plans/post-mvp-checklist.md`. Aucune certification NF525 ni attestation n'est acquise.
