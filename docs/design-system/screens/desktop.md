# Inventaire des écrans de la caisse

Fichier généré par `node apps/desktop/figma/inventory.mjs` à partir de `apps/desktop/figma/scenarios.mjs` : ne pas le modifier à la main. Les chemins des sources sont relatifs à `apps/desktop/src/`.

Les parcours suivent l’ordre d’une journée au magasin. Total : 20 parcours, 188 étapes, 228 variantes d’état, soit 416 états et 455 cadres.

- Gabarits : Caisse 1280 × 800, Tablette 1024 × 768 (écrans utilisés sur tablette), Mobile 390 × 844.
- Tous les écrans sont en thème clair ; un état représentatif par écran existe aussi en thème sombre.
- Horloge figée au 15/06/2026 à 09:30 (Europe/Paris), magasin de démonstration « Épicerie du Marché », serveur simulé en local, aucun accès au réseau.

## Sommaire

| N° | Parcours | Étapes | Variantes | Cadres |
| --- | --- | --- | --- | --- |
| 01 | Installation | 10 | 29 | 40 |
| 02 | Connexion | 9 | 6 | 16 |
| 03 | Ouverture du magasin | 8 | 4 | 13 |
| 04 | Vente | 21 | 33 | 68 |
| 05 | Paiement | 10 | 4 | 15 |
| 06 | Retours | 5 | 5 | 11 |
| 07 | Prix | 3 | 7 | 11 |
| 08 | Réception | 15 | 16 | 32 |
| 09 | Stock | 10 | 12 | 23 |
| 10 | Étiquettes | 12 | 14 | 27 |
| 11 | Tarification | 8 | 12 | 22 |
| 12 | Commandes | 11 | 9 | 24 |
| 13 | Gestion | 7 | 11 | 19 |
| 14 | Clôture Z | 4 | 3 | 8 |
| 15 | Registre et conformité | 15 | 14 | 31 |
| 16 | Restauration | 6 | 3 | 10 |
| 17 | Synchronisation | 4 | 2 | 7 |
| 18 | Réglages | 8 | 15 | 24 |
| 19 | Boutique en ligne | 13 | 18 | 32 |
| 20 | Mobile | 9 | 11 | 22 |

## 01. Installation

### Association de l’appareil

**01.01 Premier démarrage — appareil non associé** (`installation.vide`)

- Caisse 1280 × 800 · clair et sombre · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- Suite : `role=textbox[name="Code d’association"]` vers 01.02
- État « base locale en cours d’ouverture » — Ouverture (`installation.chargement`) · Caisse 1280 × 800 · `features/auth/AuthGate.tsx`
- État « base locale inaccessible, réessayer » — Ouverture (`installation.stockage`) · Caisse 1280 × 800 · `features/auth/StorageError.tsx`

**01.02 Premier démarrage — adresse et code saisis** (`installation.rempli`)

- Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- Suite : `role=button[name="Installer le serveur du magasin"]` vers 01.03
- État « adresse http du réseau local (décision provisoire) » — Premier démarrage (`installation.lan`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « association en cours » — Premier démarrage (`installation.en-cours`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « code d’association refusé » — Premier démarrage (`installation.code-invalide`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « trop de tentatives » — Premier démarrage (`installation.trop-essais`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « serveur injoignable (hors ligne) » — Premier démarrage (`installation.injoignable`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « adresse non sécurisée refusée » — Premier démarrage (`installation.non-securise`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`
- État « adresse illisible » — Premier démarrage (`installation.adresse-invalide`) · Caisse 1280 × 800 · `features/sync/FirstRunScreen.tsx`, `features/sync/PairingForm.tsx`

### Installeur du serveur

**01.03 Installeur — accueil, adresse et code d’installation** (`installation.accueil`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=textbox[name="Code d’installation"]` vers 01.04
- Retour : `role=button[name="Retour à l’association"s]` vers 01.01
- État « adresse non sécurisée » — Installeur (`installation.accueil-refuse`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « vérification du serveur en cours » — Installeur (`installation.accueil-verification`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « serveur déjà installé » — Installeur (`installation.deja-installe`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

**01.04 Installeur — accueil renseigné** (`installation.accueil-rempli`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Continuer"]` vers 01.05
- Retour : `role=button[name="Retour à l’association"s]` vers 01.03

**01.05 Installeur — connexion à PostgreSQL** (`installation.base`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Continuer"]` vers 01.06
- Retour : `role=button[name="Retour à l’association"s]` vers 01.04
- État « connexion à PostgreSQL, port invalide » — Installeur (`installation.base-invalide`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

**01.06 Installeur — vérifications réussies** (`installation.verif`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Continuer"]` vers 01.07
- État « vérifications en cours » — Installeur (`installation.verif-cours`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « avertissement à confirmer » — Installeur (`installation.verif-alerte`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « vérification bloquante » — Installeur (`installation.verif-echec`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « code d’installation incorrect » — Installeur (`installation.code-incorrect`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « trop d’essais, attente imposée » — Installeur (`installation.limite`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « installation existante détectée » — Installeur (`installation.existant`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
  - Suite : `role=button[name="Repartir de zéro"]` vers `installation.supprimer`
- État « confirmation de suppression (dialogue) » — Installeur (`installation.supprimer`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
  - Retour : `role=dialog >> role=button[name="Garder les données existantes"s]` vers `installation.existant`
- État « suppression effectuée » — Installeur (`installation.supprime`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « suppression en échec » — Installeur (`installation.suppression-refusee`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

**01.07 Installeur — comptes recommandés, mots de passe masqués** (`installation.comptes`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Continuer"]` vers 01.08
- État « préparation des comptes » — Installeur (`installation.comptes-cours`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « mots de passe affichés » — Installeur (`installation.comptes-visibles`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « comptes personnalisés, un seul compte » — Installeur (`installation.comptes-perso`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « comptes personnalisés renseignés » — Installeur (`installation.comptes-perso-rempli`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

**01.08 Installeur — récapitulatif avant installation** (`installation.recap`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Lancer l’installation"]` vers 01.09

**01.09 Installeur — installation réussie** (`installation.fait`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- Suite : `role=button[name="Continuer"]` vers 01.10
- État « installation en cours » — Installeur (`installation.installation-cours`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`
- État « étape en échec, réessayer » — Installeur (`installation.installation-echec`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

**01.10 Installeur — terminé, jeton et code d’association** (`installation.termine`)

- Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`, `features/installer/SecretField.tsx`
- Suite : `role=button[name="Associer cette caisse maintenant"]` vers `installation.termine-echec`
- État « association immédiate en échec » — Installeur (`installation.termine-echec`) · Caisse 1280 × 800 · `features/installer/InstallerScreen.tsx`

## 02. Connexion

### Création du compte gérant

**02.01 Compte gérant — nom à saisir** (`connexion.compte`)

- Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`
- Suite : `role=textbox[name="Nom du gérant"]` vers 02.02
- État « nom obligatoire » — Compte gérant (`connexion.compte-nom-manquant`) · Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`

**02.02 Compte gérant — nom saisi** (`connexion.compte-nom`)

- Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`
- Suite : `role=button[name="Continuer"]` vers 02.03

**02.03 Compte gérant — choix du code PIN** (`connexion.pin`)

- Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`
- Suite : `role=button[name="1"]` vers 02.04
- État « code PIN trop court » — Compte gérant (`connexion.pin-court`) · Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`

**02.04 Compte gérant — code PIN saisi, masqué** (`connexion.pin-saisi`)

- Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`
- Suite : `role=button[name="Continuer"]` vers 02.05

**02.05 Compte gérant — confirmation du code PIN** (`connexion.confirmation`)

- Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`
- Suite : `role=button[name="Créer le compte"]` vers 02.06
- Retour : `role=button[name="Modifier le code"s]` vers 02.04
- État « codes différents » — Compte gérant (`connexion.difference`) · Caisse 1280 × 800 · `features/auth/BootstrapScreen.tsx`, `features/auth/PinPad.tsx`

### Connexion

**02.06 Connexion — un seul utilisateur, déjà choisi** (`connexion.connexion`)

- Caisse 1280 × 800 · clair et sombre · `features/auth/SignInScreen.tsx`
- Suite : `role=button[name="2"]` vers 02.07

**02.07 Connexion — code saisi** (`connexion.code`)

- Caisse 1280 × 800 · `features/auth/SignInScreen.tsx`
- Suite : `role=button[name="Se connecter"]` vers 02.08
- État « code PIN incorrect, essais restants » — Connexion (`connexion.code-faux`) · Caisse 1280 × 800 · `features/auth/SignInScreen.tsx`
- État « verrouillée après cinq essais » — Connexion (`connexion.verrouille`) · Caisse 1280 × 800 · `features/auth/SignInScreen.tsx`

**02.08 Connexion — plusieurs utilisateurs, noms longs** (`connexion.equipe`)

- Caisse 1280 × 800 · `features/auth/SignInScreen.tsx`
- Suite : `role=button[name=/Camille Durand/]` vers 02.09

**02.09 Connexion — utilisateur choisi** (`connexion.equipe-choix`)

- Caisse 1280 × 800 · `features/auth/SignInScreen.tsx`
- État « section réservée au gérant » — Accès refusé (`connexion.refuse`) · Caisse 1280 × 800 · `App.tsx`, `app/access.ts`
  - Suite : `role=navigation >> role=button[name="Vente"s]` vers 04.01

## 03. Ouverture du magasin

### Renseigner le magasin

**03.01 Mise en route — caisse fermée tant que le magasin n’est pas renseigné** (`ouverture.accueil`)

- Caisse 1280 × 800 · clair et sombre · `App.tsx`, `features/settings/StoreSetupGuide.tsx`
- Suite : `role=button[name="Enregistrer le magasin"]` vers 03.02
- État « configuration incomplète, vue par un caissier (accès refusé) » — Vente (`ouverture.caissier`) · Caisse 1280 × 800 · `App.tsx`
- État « rappel de configuration incomplète sur les autres écrans » — Stock (`ouverture.bandeau`) · Caisse 1280 × 800 · `App.tsx`

**03.02 Mise en route — nom du magasin manquant** (`ouverture.nom-manquant`)

- Caisse 1280 × 800 · `features/settings/StoreSetupGuide.tsx`
- Suite : `role=textbox[name=/^Nom du magasin/]` vers 03.03

**03.03 Mise en route — mentions saisies** (`ouverture.rempli`)

- Caisse 1280 × 800 · `features/settings/StoreSetupGuide.tsx`
- Suite : `role=button[name="Enregistrer le magasin"]` vers 03.04

**03.04 Vente — magasin enregistré, la vente s’ouvre** (`ouverture.enregistre`)

- Caisse 1280 × 800 · `features/settings/StoreSetupGuide.tsx`
- Suite : `role=navigation >> role=button[name="Réglages"s]` vers 03.05

### Charger un magasin d’essai

**03.05 Réglages — jeu de données d’essai proposé** (`ouverture.essai`)

- Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`
- Suite : `role=button[name=/^Charger/]` vers 03.06
- État « jeu de données primeur choisi » — Réglages (`ouverture.essai-primeur`) · Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`
- État « magasin non vide, chargement refusé » — Réglages (`ouverture.essai-refus`) · Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`

**03.06 Réglages — confirmation du chargement (dialogue)** (`ouverture.essai-confirmation`)

- Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`
- Suite : `role=dialog >> role=button[name=/^Charger/]` vers 03.07
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 03.05

**03.07 Réglages — chargement en cours, interface bloquée** (`ouverture.essai-chargement`)

- Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`
- Suite : automatique vers 03.08

**03.08 Vente — magasin d’essai signalé dans la barre** (`ouverture.badge`)

- Caisse 1280 × 800 · `App.tsx`

## 04. Vente

### Grille de vente

**04.01 Vente — caisse ouverte, ticket vide** (`vente.ouverte`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · clair et sombre · `features/pos/SaleScreen.tsx`
- Suite : `[data-testid="catalogue-grid"] [data-testid^="tile-"] >> text=Lentilles` vers 04.03
- Suite : `[data-testid="pin-edit"]` vers 04.02
- Suite : `[data-testid="catalogue-grid"] [data-testid^="tile-"] >> text=Pommes` vers 04.09
- Suite : `role=button[name="Montant libre"s]` vers 04.12
- État « aucun produit à vendre » — Vente (`vente.vide`) · Caisse 1280 × 800 et Tablette 1024 × 768 · `features/pos/SaleScreen.tsx`
- État « zone épinglée remplie » — Vente (`vente.epingles-remplies`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « catégorie Vrac » — Vente (`vente.categorie`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « recherche avec résultats » — Vente (`vente.recherche`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « recherche sans résultat » — Vente (`vente.recherche-vide`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « mentions légales manquantes (alerte gérant) » — Vente (`vente.mentions`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « vue caissier : navigation réduite » — Vente (`vente.caissier`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « ticket interrompu proposé à la récupération (décision provisoire) » — Vente (`vente.interrompu`) · Caisse 1280 × 800 · clair et sombre · `features/pos/RecoverBanner.tsx`, `app/recovery.ts`
  - Suite : `role=button[name="Récupérer le ticket"]` vers `vente.recupere`
- État « caisse bloquée sans clé de signature (gérant) » — Vente (`vente.bloquee`) · Caisse 1280 × 800 · `features/pos/TillLocked.tsx`
- État « caisse bloquée, vue caissier » — Vente (`vente.bloquee-caissier`) · Caisse 1280 × 800 · `features/pos/TillLocked.tsx`

**04.02 Vente — modification des produits épinglés** (`vente.epingles`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Retour : `[data-testid="pin-edit"]` vers 04.01

### Ticket

**04.03 Vente — ticket ouvert, première ligne** (`vente.ticket`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `[data-testid="catalogue-grid"] [data-testid^="tile-"] >> text=Miel` vers 04.04
- État « encaissement d’un ticket vide refusé » — Vente (`vente.vide-encaisser`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « produit scanné sans prix » — Vente (`vente.sans-prix`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « code inconnu scanné » — Vente (`vente.code-inconnu`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « produit en rupture (dialogue) » — Vente (`vente.rupture`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
  - Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.03
- État « ticket non protégé : enregistrement local en échec » — Vente (`vente.non-protege`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « ticket récupéré » — Vente (`vente.recupere`) · Caisse 1280 × 800 · `features/pos/RecoverBanner.tsx`, `app/recovery.ts`
- État « ticket récupéré, prix modifié depuis » — Vente (`vente.recupere-prix`) · Caisse 1280 × 800 · `features/pos/RecoverBanner.tsx`, `app/recovery.ts`

**04.04 Vente — ticket ouvert, lignes à la pièce et pesée** (`vente.ticket-lignes`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · clair et sombre · `features/pos/SaleScreen.tsx`
- Suite : `role=button[name=/^Encaisser/]` vers 04.05
- Suite : `[data-testid="ticket-panel"] .kl-line >> nth=0` vers 04.06
- Suite : `role=button[name="Abandonner le ticket"s]` vers 04.07
- Suite : `[data-testid="ticket-panel"] >> role=button[name="Remise"s]` vers 04.16
- Suite : `[data-testid="ticket-panel"] >> role=button[name="En attente"s]` vers 04.19
- État « ticket long, noms de produits longs » — Vente (`vente.ticket-long`) · Caisse 1280 × 800 et Tablette 1024 × 768 · `features/pos/SaleScreen.tsx`

**04.05 Vente — passage au paiement** (`vente.paiement`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=button[name="Compte juste"s]` vers 05.02
- Retour : `role=button[name="Retour au ticket"s]` vers 04.04

**04.06 Vente — actions d’une ligne après balayage** (`vente.geste`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=button[name=/^Remise : /]` vers 04.15
- État « ligne annulée, conservée barrée » — Vente (`vente.ligne-annulee`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

**04.07 Vente — abandon du ticket (dialogue)** (`vente.abandon`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=dialog >> role=button[name="Abandonner"]` vers 04.08
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.04

**04.08 Vente — ticket abandonné, confirmation** (`vente.abandonne`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

### Pesée

**04.09 Vente — pesée, poids instable** (`vente.pesee-attente`)

- Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`
- Suite : `[data-testid="weigh-panel"]` vers 04.10
- Retour : `role=button[name="Fermer la pesée"s]` vers 04.01

**04.10 Vente — pesée, poids stable** (`vente.pesee`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · clair et sombre · `features/pos/WeighPanel.tsx`
- Suite : `role=button[name="Ajouter au ticket"]` vers 04.11
- Retour : `role=button[name="Fermer la pesée"s]` vers 04.01
- État « balance déconnectée » — Vente (`vente.pesee-balance`) · Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`
- État « pesée avec contenant » — Vente (`vente.pesee-contenant`) · Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`
- État « tare saisie invalide » — Vente (`vente.pesee-tare`) · Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`
- État « tare supérieure au poids » — Vente (`vente.pesee-tare-haute`) · Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`
- État « poids saisi à la main, magasin d’essai (décision provisoire) » — Vente (`vente.pesee-manuelle`) · Caisse 1280 × 800 · `features/pos/WeighPanel.tsx`, `features/Provisional.tsx`

**04.11 Vente — ligne pesée ajoutée au ticket** (`vente.pesee-ajoutee`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · `features/pos/SaleScreen.tsx`
- Suite : `role=button[name=/^Encaisser/]` vers 04.05
- État « ligne au poids saisi (décision provisoire) » — Vente (`vente.pesee-manuelle-ligne`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`, `features/Provisional.tsx`
- État « étiquette de pesée scannée » — Vente (`vente.etiquette`) · Caisse 1280 × 800 · `features/pos/printedLabel.ts`, `features/pos/SaleScreen.tsx`
- État « étiquette périmée, prix actuel appliqué (décision provisoire) » — Vente (`vente.etiquette-perimee`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`, `features/Provisional.tsx`

### Montant libre

**04.12 Vente — montant libre, saisie vide** (`vente.libre`)

- Caisse 1280 × 800 · `features/pos/FreeAmountPanel.tsx`
- Suite : `[data-testid="free-panel"] >> role=button[name="5"]` vers 04.13

**04.13 Vente — montant libre saisi** (`vente.libre-saisi`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · `features/pos/FreeAmountPanel.tsx`
- Suite : `[data-testid="free-panel"] >> role=button[name=/^Ajouter/]` vers 04.14

**04.14 Vente — ligne en montant libre ajoutée** (`vente.libre-ajoute`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

### Remises

**04.15 Vente — remise sur une ligne (dialogue)** (`vente.remise-ligne`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.06

**04.16 Vente — remise sur le ticket, sans valeur** (`vente.remise`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=dialog >> role=button[name="1"]` vers 04.17
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.04
- État « remises prédéfinies proposées » — Vente (`vente.remise-preselections`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

**04.17 Vente — remise de 10 %** (`vente.remise-pourcent`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=dialog >> role=button[name=/^Appliquer/]` vers 04.18
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.16
- État « remise en euros » — Vente (`vente.remise-montant`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « remise supérieure au total » — Vente (`vente.remise-erreur`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

**04.18 Vente — remise appliquée au ticket** (`vente.remise-appliquee`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

### Tickets en attente

**04.19 Vente — ticket mis en attente, confirmation** (`vente.en-attente`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=button[name=/^En attente \(/]` vers 04.20

**04.20 Vente — liste des tickets en attente (dialogue)** (`vente.attente-liste`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : `role=button[name=/^Reprendre le ticket/]` vers 04.21
- Retour : `role=dialog >> role=button[name="Fermer"s]` vers 04.19
- État « aucun ticket en attente » — Vente (`vente.attente-vide`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
  - Retour : `role=dialog >> role=button[name="Fermer"s]` vers 04.01
- État « reprise impossible, un ticket est ouvert » — Vente (`vente.attente-bloquee`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « annulation d’un ticket en attente (dialogue) » — Vente (`vente.attente-annuler`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
  - Retour : `role=dialog >> role=button[name="Annuler"s]` vers 04.20

**04.21 Vente — ticket repris** (`vente.attente-reprise`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`

## 05. Paiement

### Espèces

**05.01 Paiement — espèces, montant reçu à saisir** (`paiement.especes`)

- Caisse 1280 × 800 · clair et sombre · `features/pos/PaymentView.tsx`
- Suite : `role=button[name="Compte juste"]` vers 05.02
- Suite : `role=group[name="Mode de paiement"] >> role=button[name="Carte"s]` vers 05.04
- Suite : `role=button[name="Paiement partiel"s]` vers 05.06
- Suite : `role=switch[name="Imprimer le ticket"]` vers 05.09
- Retour : `role=button[name="Retour au ticket"s]` vers 04.04

**05.02 Paiement — espèces, rendu de monnaie** (`paiement.especes-recu`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=button[name="Valider le ticket"]` vers 05.03
- Retour : `role=button[name="Retour au ticket"s]` vers 05.01
- État « espèces, compte juste » — Paiement (`paiement.especes-juste`) · Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- État « espèces insuffisantes, validation impossible » — Paiement (`paiement.especes-insuffisant`) · Caisse 1280 × 800 · `features/pos/PaymentView.tsx`

**05.03 Vente — ticket validé avec rendu** (`paiement.valide-rendu`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : automatique vers 04.01

### Carte et chèque

**05.04 Paiement — carte** (`paiement.carte`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=button[name="Paiement accepté"]` vers 05.05
- Retour : `role=button[name="Retour au ticket"s]` vers 05.01
- État « chèque » — Paiement (`paiement.cheque`) · Caisse 1280 × 800 · `features/pos/PaymentView.tsx`

**05.05 Vente — ticket validé, prêt pour le suivant** (`paiement.valide`)

- Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- Suite : automatique vers 04.01

### Paiement partiel

**05.06 Paiement — paiement partiel, montant à saisir (dialogue)** (`paiement.partiel`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=dialog >> role=button[name="1"]` vers 05.07
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 05.01

**05.07 Paiement — paiement partiel saisi (dialogue)** (`paiement.partiel-saisi`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=dialog >> role=button[name=/^Ajouter/]` vers 05.08
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 05.06
- État « montant partiel trop élevé » — Paiement (`paiement.partiel-trop`) · Caisse 1280 × 800 · `features/pos/PaymentView.tsx`

**05.08 Paiement — reste à payer après un paiement partiel** (`paiement.partiel-reste`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`

### Ticket imprimé

**05.09 Paiement — impression du ticket demandée** (`paiement.impression`)

- Caisse 1280 × 800 · `features/pos/PaymentView.tsx`
- Suite : `role=button[name="Compte juste"]` vers 05.10

**05.10 Ticket — ticket de caisse envoyé à l’impression** (`paiement.ticket`)

- Caisse 1280 × 800 · `features/pos/TicketPrintView.tsx`, `features/pos/receipt.ts`, `app/print.tsx`

## 06. Retours

### Retrouver un ticket

**06.01 Retours — tickets du jour** (`retours.liste`)

- Caisse 1280 × 800 · clair et sombre · `features/pos/ReturnsScreen.tsx`
- Suite : `tbody tr >> nth=0` vers 06.02
- État « aucun ticket pour ce numéro » — Retours (`retours.vide`) · Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`
- État « aucune vente aujourd’hui » — Retours (`retours.jour-vide`) · Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`
- État « code scanné qui n’est pas un ticket » — Retours (`retours.code-refuse`) · Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`
- État « caisse bloquée sans clé de signature » — Retours (`retours.bloques`) · Caisse 1280 × 800 · `features/pos/TillLocked.tsx`

### Rembourser

**06.02 Retours — lignes du ticket, rien de sélectionné** (`retours.ticket`)

- Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`
- Suite : `role=checkbox >> nth=0` vers 06.03
- Suite : `role=button[name="Imprimer un duplicata"s]` vers 06.05
- État « ligne déjà remboursée » — Retours (`retours.deja`) · Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`

**06.03 Retours — ligne sélectionnée, montant à rembourser** (`retours.selection`)

- Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`
- Suite : `role=button[name=/^Rembourser/]` vers 06.04

**06.04 Retours — retour enregistré, confirmation** (`retours.enregistre`)

- Caisse 1280 × 800 · `features/pos/ReturnsScreen.tsx`

### Duplicata

**06.05 Ticket — duplicata du ticket envoyé à l’impression** (`retours.duplicata`)

- Caisse 1280 × 800 · `features/pos/TicketPrintView.tsx`, `features/pos/ReturnsScreen.tsx`
- Retour : automatique vers 06.02

## 07. Prix

### Saisie manuelle

**07.01 Prix — prix en vigueur** (`prix.liste`)

- Caisse 1280 × 800 · clair et sombre · `features/pos/PricesScreen.tsx`
- Suite : `tbody tr >> text=Pommes Gala` vers 07.02
- État « aucun produit » — Prix (`prix.vide`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- État « recherche sans résultat » — Prix (`prix.recherche-vide`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- État « réglages des étiquettes de pesée et contenants » — Prix (`prix.etiquettes`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- État « code article enregistré » — Prix (`prix.code-article`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- État « seuil de stock bas enregistré » — Prix (`prix.seuil`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- État « contenant créé » — Prix (`prix.contenant`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`

**07.02 Prix — modification d’un prix dans le tableau** (`prix.saisie`)

- Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`
- Suite : `role=button[name=/^Enregistrer/] >> nth=0` vers 07.03
- Retour : `role=button[name="Annuler"s]` vers 07.01
- État « prix sous la marge plancher refusé » — Prix (`prix.plancher`) · Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`

**07.03 Prix — prix enregistré** (`prix.enregistre`)

- Caisse 1280 × 800 · `features/pos/PricesScreen.tsx`

## 08. Réception

### Bons de livraison

**08.01 Réception — nouvelle réception et historique** (`reception.liste`)

- Caisse 1280 × 800 · clair et sombre · `features/receiving/DeliveryStart.tsx`
- Suite : `role=button[name="Nouveau fournisseur"]` vers 08.02
- Suite : `role=button[name="Détail"s] >> nth=0` vers `reception.detail`
- État « aucune réception » — Réception (`reception.vide`) · Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`
- État « détail d’une réception validée (dialogue) » — Réception (`reception.detail`) · Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`, `features/receiving/DeliveryDetail.tsx`
  - Retour : `role=dialog >> role=button[name="Fermer"s]` vers 08.01
- État « réception ouverte à reprendre » — Réception (`reception.en-cours`) · Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`

**08.02 Réception — nouveau fournisseur** (`reception.fournisseur`)

- Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`
- Suite : `role=button[name="Créer le fournisseur"]` vers 08.03

**08.03 Réception — bon de livraison saisi** (`reception.saisie`)

- Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`
- Suite : `role=button[name="Ouvrir la réception"]` vers 08.04
- État « fournisseur manquant » — Réception (`reception.sans-fournisseur`) · Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`
- État « numéro de bon manquant » — Réception (`reception.sans-numero`) · Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`

### Scanner

**08.04 Réception — attente du premier colis** (`reception.ouverte`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- Suite : `role=textbox[name="Code scanné"]` vers 08.05
- Suite : `role=button[name="Chercher par nom"s]` vers 08.10
- Suite : automatique vers 08.11
- Retour : `role=button[name="Retour aux réceptions"s]` vers 08.01

**08.05 Réception — colis reconnu, ligne à compléter** (`reception.reconnu`)

- Caisse 1280 × 800 · `features/receiving/LineEditor.tsx`
- Suite : `role=textbox[name="N° de lot"]` vers 08.06
- Suite : `role=button[name="Confirmer la ligne"s]` vers 08.08
- Retour : `role=button[name="Annuler"s]` vers 08.04
- État « code GS1-128 lu : lot et date préremplis » — Réception (`reception.gs1`) · Caisse 1280 × 800 · `features/receiving/LineEditor.tsx`, `features/receiving/Workspace.tsx`
- État « code illisible refusé » — Réception (`reception.rejete`) · Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- État « produit connu chez un autre fournisseur » — Réception (`reception.autre-fournisseur`) · Caisse 1280 × 800 · `features/receiving/SupplierReferenceForm.tsx`, `features/receiving/Workspace.tsx`

**08.06 Réception — lot, date et prix saisis** (`reception.complete`)

- Caisse 1280 × 800 · `features/receiving/LineEditor.tsx`
- Suite : `role=button[name="Confirmer la ligne"]` vers 08.07
- Retour : `role=button[name="Annuler"s]` vers 08.05
- État « format de date invalide » — Réception (`reception.date-invalide`) · Caisse 1280 × 800 · `features/receiving/LineEditor.tsx`

**08.07 Réception — ligne ajoutée à la réception** (`reception.ligne`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- Suite : `role=button[name="Valider la réception"]` vers 08.15
- Suite : automatique vers 08.13

### Blocage lot et DLC/DDM

**08.08 Réception — ligne préemballée sans lot ni date** (`reception.lot-manquant`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- Suite : `role=button[name="Valider la réception"]` vers 08.09

**08.09 Réception — validation bloquée : lot et DLC/DDM obligatoires** (`reception.bloquee`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`, `features/receiving/LineEditor.tsx`

### Code inconnu et recherche

**08.10 Réception — recherche par nom** (`reception.recherche`)

- Caisse 1280 × 800 · `features/receiving/NameSearch.tsx`
- Retour : `role=button[name="Fermer"s]` vers 08.04
- État « résultats de la recherche par nom » — Réception (`reception.recherche-resultats`) · Caisse 1280 × 800 · `features/receiving/NameSearch.tsx`
- État « aucun produit trouvé, créer la fiche » — Réception (`reception.recherche-vide`) · Caisse 1280 × 800 · `features/receiving/NameSearch.tsx`

**08.11 Réception — fiche préremplie par Open Food Facts** (`reception.nouveau-off`)

- Caisse 1280 × 800 · `features/receiving/ProductForm.tsx`, `features/receiving/Workspace.tsx`
- Suite : `role=button[name="Créer le produit"]` vers 08.12
- Retour : `role=button[name="Annuler"s]` vers 08.04
- État « code absent d’Open Food Facts » — Réception (`reception.nouveau-introuvable`) · Caisse 1280 × 800 · `features/receiving/ProductForm.tsx`, `features/receiving/Workspace.tsx`
- État « Open Food Facts en erreur » — Réception (`reception.nouveau-indisponible`) · Caisse 1280 × 800 · `features/receiving/ProductForm.tsx`, `features/receiving/Workspace.tsx`
- État « hors ligne, fiche à saisir » — Réception (`reception.nouveau-hors-ligne`) · Caisse 1280 × 800 · `features/receiving/ProductForm.tsx`, `features/receiving/Workspace.tsx`

**08.12 Réception — champs obligatoires manquants** (`reception.nouveau-erreurs`)

- Caisse 1280 × 800 · `features/receiving/ProductForm.tsx`, `features/receiving/Workspace.tsx`

### Bacs

**08.13 Réception — verser la ligne en vrac dans un bac** (`reception.bac-verser`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- Suite : `role=button[name=/^Verser dans le bac/]` vers 08.14
- État « bac scanné sans ligne en vrac » — Réception (`reception.bac-vide`) · Caisse 1280 × 800 · `features/receiving/Workspace.tsx`
- État « bac inconnu » — Réception (`reception.bac-inconnu`) · Caisse 1280 × 800 · `features/receiving/Workspace.tsx`

**08.14 Réception — ligne affectée au bac** (`reception.bac-verse`)

- Caisse 1280 × 800 · `features/receiving/Workspace.tsx`

### Validation

**08.15 Réception — réception validée : lots créés, étiquettes en file** (`reception.validee`)

- Caisse 1280 × 800 · `features/receiving/DeliveryStart.tsx`, `features/receiving/Workspace.tsx`

## 09. Stock

### Stock par produit

**09.01 Stock — stock par produit et lots à écouler** (`stock.liste`)

- Caisse 1280 × 800 · clair et sombre · `features/stock/StockScreen.tsx`
- Suite : `[data-testid="stock-toolbar"] >> role=button[name="Sous le seuil"]` vers 09.02
- Suite : `role=button[name="Enregistrer une perte : Pommes Gala"s]` vers 09.03
- Suite : `role=button[name="Réglages du stock : Riz complet"s]` vers 09.06
- Suite : `role=button[name="Nouveau produit"s]` vers 09.07
- Suite : automatique vers 09.09
- État « aucun stock ni bac » — Stock (`stock.vide`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « recherche d’un produit » — Stock (`stock.recherche`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « aucun produit ne correspond » — Stock (`stock.recherche-vide`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

**09.02 Stock — filtre « Sous le seuil »** (`stock.sous-seuil`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « tri « Par DLC » » — Stock (`stock.par-dlc`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

### Pertes et seuils

**09.03 Stock — enregistrer une perte (dialogue)** (`stock.perte`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- Suite : `role=dialog >> role=textbox[name="Motif"]` vers 09.04
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 09.01

**09.04 Stock — perte saisie (dialogue)** (`stock.perte-saisie`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- Suite : `role=dialog >> role=button[name="Enregistrer la perte"]` vers 09.05
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 09.03
- État « quantité manquante » — Stock (`stock.perte-quantite`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « motif manquant » — Stock (`stock.perte-motif`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « quantité supérieure au lot » — Stock (`stock.perte-trop`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

**09.05 Stock — perte enregistrée** (`stock.perte-faite`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

**09.06 Stock — réglages de stock d’un produit (dialogue)** (`stock.seuil`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 09.01

### Nouveau produit

**09.07 Nouveau produit — fiche vierge** (`stock.nouveau`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`, `features/receiving/ProductForm.tsx`
- Suite : `role=button[name="Créer le produit"s]` vers 09.08
- Retour : `role=button[name="Annuler"s]` vers 09.01
- État « champs obligatoires manquants » — Nouveau produit (`stock.nouveau-erreurs`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

**09.08 Stock — produit créé** (`stock.nouveau-cree`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

### Bacs de vrac

**09.09 Stock — bacs de vrac, pleins et vides** (`stock.bacs`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- Suite : `role=button[name="Remplir"] >> nth=0` vers 09.10
- État « aucun bac » — Stock (`stock.bacs-aucun`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « bac créé » — Stock (`stock.bac-cree`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- État « code de bac déjà utilisé » — Stock (`stock.bac-refuse`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

**09.10 Stock — remplir un bac (dialogue)** (`stock.remplir`)

- Caisse 1280 × 800 · `features/stock/StockScreen.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 09.09
- État « aucun lot à verser » — Stock (`stock.remplir-sans-lot`) · Caisse 1280 × 800 · `features/stock/StockScreen.tsx`

## 10. Étiquettes

### File d’impression

**10.01 File d’impression — étiquettes à imprimer** (`etiquettes.file`)

- Caisse 1280 × 800 · clair et sombre · `features/labels/PrintQueue.tsx`
- Suite : `role=button[name=/^Tout imprimer/] >> nth=-1` vers 10.02
- Suite : `role=group[name="Sections des étiquettes"] >> role=button[name="Pesée en rayon"s]` vers 10.05
- Suite : `role=group[name="Sections des étiquettes"] >> role=button[name="Reconditionner"s]` vers 10.08
- Suite : `role=group[name="Sections des étiquettes"] >> role=button[name="Modèles"s]` vers 10.11
- État « file vide » — File d’impression (`etiquettes.vide`) · Caisse 1280 × 800 · `features/labels/PrintQueue.tsx`
- État « étiquettes à remplacer après changement de prix » — File d’impression (`etiquettes.a-remplacer`) · Caisse 1280 × 800 · `features/labels/PrintQueue.tsx`
- État « vue caissier » — File d’impression (`etiquettes.caissier`) · Caisse 1280 × 800 · `features/labels/LabelsScreen.tsx`

**10.02 Planche d’étiquettes — envoyée à l’imprimante** (`etiquettes.planche`)

- Caisse 1280 × 800 · `features/labels/LabelSheet.tsx`, `features/labels/LabelView.tsx`, `features/labels/usePrinting.ts`
- Suite : automatique vers 10.03

**10.03 File d’impression — après impression** (`etiquettes.imprimees`)

- Caisse 1280 × 800 · `features/labels/PrintQueue.tsx`
- Suite : `[data-testid="queue-printed"] >> role=button >> nth=0` vers 10.04

**10.04 File d’impression — historique d’une étiquette, prix figé (dialogue)** (`etiquettes.historique`)

- Caisse 1280 × 800 · `features/labels/PrintHistory.tsx`
- Retour : `role=dialog >> role=button[name="Fermer"s]` vers 10.03

### Pesée en rayon

**10.05 Pesée en rayon — produit et lot, en attente du poids** (`etiquettes.pesee`)

- Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`
- Suite : `[data-testid="shelf-weight"]` vers 10.06
- État « poids instable » — Pesée en rayon (`etiquettes.pesee-instable`) · Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`
- État « balance déconnectée » — Pesée en rayon (`etiquettes.pesee-deconnectee`) · Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`
- État « aucun lot à peser » — Pesée en rayon (`etiquettes.pesee-vide`) · Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`

**10.06 Pesée en rayon — poids stable** (`etiquettes.pesee-stable`)

- Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`
- Suite : `role=button[name="Peser et imprimer"]` vers 10.07
- État « étiquette imprimée, confirmation à l’écran » — Pesée en rayon (`etiquettes.pesee-faite`) · Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`
- État « impression refusée : produit sans code article » — Pesée en rayon (`etiquettes.pesee-refusee`) · Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`

**10.07 Planche d’étiquettes — étiquette de pesée envoyée à l’imprimante** (`etiquettes.pesee-imprimee`)

- Caisse 1280 × 800 · `features/labels/ShelfWeighing.tsx`, `features/labels/LabelSheet.tsx`

### Reconditionner

**10.08 Reconditionner — formulaire vierge** (`etiquettes.recond`)

- Caisse 1280 × 800 · `features/labels/RepackForm.tsx`
- Suite : `role=textbox[name="Nombre de sachets"]` vers 10.09
- État « aucun lot à reconditionner » — Reconditionner (`etiquettes.recond-vide`) · Caisse 1280 × 800 · `features/labels/RepackForm.tsx`

**10.09 Reconditionner — sachets saisis** (`etiquettes.recond-saisi`)

- Caisse 1280 × 800 · `features/labels/RepackForm.tsx`
- Suite : `role=button[name="Mettre en file"]` vers 10.10
- État « nombre de sachets manquant » — Reconditionner (`etiquettes.recond-erreur`) · Caisse 1280 × 800 · `features/labels/RepackForm.tsx`
- État « poids invalide » — Reconditionner (`etiquettes.recond-poids`) · Caisse 1280 × 800 · `features/labels/RepackForm.tsx`
- État « ingrédients manquants » — Reconditionner (`etiquettes.recond-ingredients`) · Caisse 1280 × 800 · `features/labels/RepackForm.tsx`

**10.10 Reconditionner — ajouté à la file** (`etiquettes.recond-file`)

- Caisse 1280 × 800 · `features/labels/RepackForm.tsx`

### Modèles

**10.11 Modèles — modèle d’étiquette et aperçu** (`etiquettes.modele`)

- Caisse 1280 × 800 · `features/labels/TemplateEditor.tsx`
- Suite : `role=button[name="Enregistrer le modèle"]` vers 10.12
- État « dimensions invalides » — Modèles (`etiquettes.modele-erreur`) · Caisse 1280 × 800 · `features/labels/TemplateEditor.tsx`
- État « enregistrement réservé au gérant (permission) » — Modèles (`etiquettes.modele-caissier`) · Caisse 1280 × 800 · `features/labels/TemplateEditor.tsx`

**10.12 Modèles — modèle enregistré** (`etiquettes.modele-enregistre`)

- Caisse 1280 × 800 · `features/labels/TemplateEditor.tsx`

## 11. Tarification

### Calculateur

**11.01 Calculateur — en attente du prix du colis** (`tarification.calcul`)

- Caisse 1280 × 800 · clair et sombre · `features/pricing/Calculator.tsx`
- Suite : `role=textbox[name="Prix du colis HT"]` vers 11.02
- Suite : `role=group[name="Sections du prix"] >> role=button[name=/^Prix à valider/]` vers 11.04
- Suite : `role=group[name="Sections du prix"] >> role=button[name="Règles"s]` vers 11.06
- Suite : `role=group[name="Sections du prix"] >> role=button[name="Historique"s]` vers 11.08

**11.02 Calculateur — prix calculé et détaillé** (`tarification.calcul-prix`)

- Caisse 1280 × 800 · `features/pricing/Calculator.tsx`
- Suite : `role=button[name=/^Valider ce prix/]` vers 11.03
- État « freinte invalide » — Calculateur (`tarification.calcul-erreur`) · Caisse 1280 × 800 · `features/pricing/Calculator.tsx`

**11.03 Calculateur — prix validé** (`tarification.calcul-valide`)

- Caisse 1280 × 800 · `features/pricing/Calculator.tsx`

### Prix à valider

**11.04 Prix à valider — propositions après réception** (`tarification.file`)

- Caisse 1280 × 800 · clair et sombre · `features/pricing/ReviewQueue.tsx`
- Suite : `role=button[name="Accepter"] >> nth=0` vers 11.05
- État « ajustement d’une proposition » — Prix à valider (`tarification.ajuste`) · Caisse 1280 × 800 · `features/pricing/ReviewQueue.tsx`
  - Retour : `role=button[name="Annuler"s]` vers 11.04
- État « ajustement sous le plancher refusé » — Prix à valider (`tarification.ajuste-plancher`) · Caisse 1280 × 800 · `features/pricing/ReviewQueue.tsx`
- État « rien à valider » — Prix à valider (`tarification.file-vide`) · Caisse 1280 × 800 · `features/pricing/ReviewQueue.tsx`

**11.05 Prix à valider — prix accepté** (`tarification.accepte`)

- Caisse 1280 × 800 · `features/pricing/ReviewQueue.tsx`
- État « proposition ignorée » — Prix à valider (`tarification.ignore`) · Caisse 1280 × 800 · `features/pricing/ReviewQueue.tsx`

### Règles, frais et freinte

**11.06 Règles de marge — règle du magasin** (`tarification.regles`)

- Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- Suite : `role=button[name="Enregistrer la règle"]` vers 11.07
- État « pourcentage invalide, enregistrement désactivé » — Règles de marge (`tarification.regle-erreur`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- État « plancher supérieur à la cible, enregistrement désactivé » — Règles de marge (`tarification.regle-plancher`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- État « règle par catégorie » — Règles de marge (`tarification.regle-categorie`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- État « règle par produit » — Règles de marge (`tarification.regle-produit`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- État « frais d’approche et freinte » — Règles de marge (`tarification.frais`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`

**11.07 Règles de marge — règle enregistrée** (`tarification.regle-enregistree`)

- Caisse 1280 × 800 · `features/pricing/Rules.tsx`
- État « frais d’approche enregistrés » — Règles de marge (`tarification.frais-enregistres`) · Caisse 1280 × 800 · `features/pricing/Rules.tsx`

### Historique

**11.08 Historique — coûts, prix et marges** (`tarification.historique`)

- Caisse 1280 × 800 · `features/pricing/History.tsx`
- État « aucun coût relevé » — Historique (`tarification.historique-vide`) · Caisse 1280 × 800 · `features/pricing/History.tsx`

## 12. Commandes

### File de préparation

**12.01 Vente — nouvelle commande signalée dans la barre** (`commandes.arrivee`)

- Caisse 1280 × 800 · `App.tsx`, `features/orders/arrivals.ts`
- Suite : `role=button[name=/^Nouvelle commande/]` vers 12.02

**12.02 Commandes — commandes à accepter** (`commandes.nouvelles`)

- Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`
- Suite : `[data-testid="order-K-4822"] >> role=button[name="Accepter"]` vers 12.03
- État « aucune commande » — Commandes (`commandes.vide`) · Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`

**12.03 Commandes — à accepter, en préparation et prêtes** (`commandes.file`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · clair et sombre · `features/orders/OrdersScreen.tsx`
- Suite : `[data-testid="order-K-4822"] >> role=button[name="Détail"]` vers 12.04
- Suite : `[data-testid="order-K-4821"] >> role=button[name="Annuler"s]` vers 12.05
- Suite : `[data-testid="order-K-4823"] >> role=button[name="Encaisser"s]` vers 12.09
- État « coordonnées indisponibles hors ligne » — Commandes (`commandes.hors-ligne`) · Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`, `features/orders/useContacts.ts`, `features/orders/api.ts`

### Détail

**12.04 Commandes — détail d’une commande en préparation (dialogue)** (`commandes.detail`)

- Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`
- Suite : `role=dialog >> role=button[name="Réinitialiser le mot de passe du client"s]` vers 12.07
- Retour : `role=dialog >> role=button[name="Fermer"s]` vers 12.03
- État « ligne marquée indisponible » — Commandes (`commandes.detail-indisponible`) · Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`
- État « détail d’une commande prête » — Commandes (`commandes.detail-pret`) · Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`
- État « appareil sans droit sur les coordonnées » — Commandes (`commandes.detail-refuse`) · Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`

### Annulation

**12.05 Commandes — annulation avec motif (dialogue)** (`commandes.annuler`)

- Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`
- Suite : `role=dialog >> role=button[name="Annuler la commande"]` vers 12.06
- Retour : `role=dialog >> role=button[name="Garder la commande"s]` vers 12.03

**12.06 Commandes — commande annulée, retirée de la file** (`commandes.annulee`)

- Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`

### Mot de passe client

**12.07 Commandes — réinitialisation du mot de passe (dialogue, décision provisoire)** (`commandes.mdp`)

- Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`, `features/Provisional.tsx`
- Suite : `role=dialog >> role=button[name="Réinitialiser"]` vers 12.08
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 12.04
- État « réinitialisation hors ligne impossible » — Commandes (`commandes.mdp-hors-ligne`) · Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`

**12.08 Commandes — mot de passe temporaire affiché une fois** (`commandes.mdp-temporaire`)

- Caisse 1280 × 800 · `features/orders/OrderDetailDialog.tsx`
- Retour : `role=dialog >> role=button[name="Fermer"s]` vers 12.04

### Retrait en caisse

**12.09 Vente — retrait : produits au poids à peser** (`commandes.retrait`)

- Caisse 1280 × 800 et Tablette 1024 × 768 · `features/orders/PickupPanel.tsx`
- Suite : `[data-testid="pickup-panel"] >> role=button[name=/^Peser/] >> nth=0` vers 12.10
- État « article non servi » — Vente (`commandes.retrait-non-servi`) · Caisse 1280 × 800 · `features/orders/PickupPanel.tsx`
- État « encaissement refusé tant qu’il reste à peser » — Vente (`commandes.retrait-encaisser`) · Caisse 1280 × 800 · `features/pos/SaleScreen.tsx`
- État « retrait refusé : un ticket est en cours (dialogue) » — Commandes (`commandes.retrait-ticket-ouvert`) · Caisse 1280 × 800 · `features/orders/OrdersScreen.tsx`
  - Retour : `role=dialog >> role=button[name="Annuler"s]` vers 12.03

**12.10 Vente — pesée d’un article commandé** (`commandes.retrait-pesee`)

- Caisse 1280 × 800 · `features/orders/PickupPanel.tsx`, `features/pos/WeighPanel.tsx`
- Suite : `role=button[name="Ajouter au ticket"s]` vers 12.11
- Retour : `role=button[name="Fermer la pesée"s]` vers 12.09

**12.11 Vente — article pesé ajouté au prix de la commande** (`commandes.retrait-pese`)

- Caisse 1280 × 800 · `features/orders/PickupPanel.tsx`

## 13. Gestion

### Remises prédéfinies

**13.01 Gestion — remises prédéfinies** (`gestion.remises`)

- Caisse 1280 × 800 · `features/management/DiscountPresets.tsx`
- Suite : `[data-testid="discount-presets"] >> role=button[name=/^Ajouter/]` vers 13.02
- Suite : automatique vers 13.03
- Suite : `role=button[name="Commandes"s]` vers 13.06
- Suite : `role=button[name="Boutique en ligne"s]` vers 19.01
- État « aucune remise prédéfinie » — Gestion (`gestion.regles`) · Caisse 1280 × 800 · clair et sombre · `features/management/DiscountPresets.tsx`
- État « liste enregistrée » — Gestion (`gestion.remise-retiree`) · Caisse 1280 × 800 · `features/management/DiscountPresets.tsx`

**13.02 Gestion — nouvelle remise** (`gestion.remise-nouvelle`)

- Caisse 1280 × 800 · `features/management/DiscountPresets.tsx`
- Retour : `role=button[name="Annuler"s]` vers 13.01
- État « libellé et valeur manquants » — Gestion (`gestion.remise-erreur`) · Caisse 1280 × 800 · `features/management/DiscountPresets.tsx`

### Tares des sacs

**13.03 Gestion — tares des sacs (décision provisoire)** (`gestion.sacs`)

- Caisse 1280 × 800 · `features/management/BagTares.tsx`, `features/Provisional.tsx`
- Suite : automatique vers 13.04
- État « tare invalide » — Gestion (`gestion.sacs-erreur`) · Caisse 1280 × 800 · `features/management/BagTares.tsx`
- État « tares enregistrées » — Gestion (`gestion.sacs-enregistres`) · Caisse 1280 × 800 · `features/management/BagTares.tsx`

### Zone dynamique

**13.04 Gestion — réglages de la zone dynamique** (`gestion.dynamique`)

- Caisse 1280 × 800 · `features/settings/DynamicSettings.tsx`
- Suite : `role=button[name=/défaut|Réinitialiser/]` vers 13.05
- État « valeur invalide » — Gestion (`gestion.dynamique-erreur`) · Caisse 1280 × 800 · `features/settings/DynamicSettings.tsx`
- État « somme des pondérations différente de 100 » — Gestion (`gestion.dynamique-poids`) · Caisse 1280 × 800 · `features/settings/DynamicSettings.tsx`
- État « réglages enregistrés » — Gestion (`gestion.dynamique-enregistre`) · Caisse 1280 × 800 · `features/settings/DynamicSettings.tsx`

**13.05 Gestion — retour aux valeurs par défaut (dialogue)** (`gestion.dynamique-reinit`)

- Caisse 1280 × 800 · `features/settings/DynamicSettings.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 13.04

### Commandes en ligne

**13.06 Gestion — commandes en ligne désactivées** (`gestion.commandes`)

- Caisse 1280 × 800 · `features/management/OrderSettingsPanel.tsx`
- Suite : `[data-testid="order-settings"] >> role=switch >> nth=0` vers 13.07
- État « durée de créneau invalide » — Gestion (`gestion.commandes-erreur`) · Caisse 1280 × 800 · `features/management/OrderSettingsPanel.tsx`
- État « réglages enregistrés » — Gestion (`gestion.commandes-enregistre`) · Caisse 1280 × 800 · `features/management/OrderSettingsPanel.tsx`

**13.07 Gestion — activées, aucun jour ouvert** (`gestion.commandes-actives`)

- Caisse 1280 × 800 · `features/management/OrderSettingsPanel.tsx`
- État « horaires de retrait saisis » — Gestion (`gestion.commandes-horaires`) · Caisse 1280 × 800 · `features/management/OrderSettingsPanel.tsx`

## 14. Clôture Z

### Clôture Z

**14.01 Clôture Z — journée en cours, espèces à compter** (`cloture.journee`)

- Caisse 1280 × 800 · clair et sombre · `features/pos/ClosingScreen.tsx`
- Suite : `role=button[name="7"]` vers 14.02
- État « Z d’un jour précédent non fait » — Clôture Z (`cloture.retard`) · Caisse 1280 × 800 · `features/pos/ClosingScreen.tsx`
- État « aucune activité depuis le dernier Z » — Clôture Z (`cloture.dernier`) · Caisse 1280 × 800 · `features/pos/ClosingScreen.tsx`
- État « caisse bloquée sans clé de signature » — Clôture Z (`cloture.bloquee`) · Caisse 1280 × 800 · `features/pos/TillLocked.tsx`

**14.02 Clôture Z — espèces comptées, écart affiché** (`cloture.comptees`)

- Caisse 1280 × 800 · `features/pos/ClosingScreen.tsx`
- Suite : `role=button[name=/^Clôturer/]` vers 14.03

**14.03 Clôture Z — confirmation (dialogue)** (`cloture.confirmation`)

- Caisse 1280 × 800 · `features/pos/ClosingScreen.tsx`
- Suite : `role=dialog >> role=button[name="Clôturer"]` vers 14.04
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 14.02

**14.04 Clôture Z — journée clôturée** (`cloture.close`)

- Caisse 1280 × 800 · `features/pos/ClosingScreen.tsx`

## 15. Registre et conformité

### Registre

**15.01 Registre — lots reçus** (`registre.lots`)

- Caisse 1280 × 800 · clair et sombre · `features/register/RegisterScreen.tsx`
- Suite : `tbody tr >> text=Riz complet` vers 15.02
- Suite : `role=button[name="Imprimer"s]` vers 15.03
- Suite : `role=group[name="Mode de recherche"] >> role=button[name="Recherche montante"s]` vers 15.04
- Suite : `role=navigation >> role=button[name="Conformité"s]` vers 15.06
- État « registre vide » — Registre (`registre.vide`) · Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`
- État « filtre par numéro de lot sans résultat » — Registre (`registre.filtre`) · Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`

**15.02 Registre — traçabilité d’un lot (dialogue)** (`registre.lot`)

- Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`
- Retour : `role=dialog >> role=button[name="Fermer le lot"s]` vers 15.01

**15.03 Registre imprimé — registre envoyé à l’impression** (`registre.impression`)

- Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`
- Retour : automatique vers 15.01

### Recherche montante

**15.04 Recherche montante — produit et jour à choisir** (`registre.montante`)

- Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`
- Suite : `role=button[name="Rechercher les lots"s]` vers 15.05

**15.05 Recherche montante — lots vendus ce jour** (`registre.montante-resultat`)

- Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`
- État « aucune vente ce jour » — Recherche montante (`registre.montante-vide`) · Caisse 1280 × 800 · `features/register/RegisterScreen.tsx`

### Clé et audit

**15.06 Conformité — clé enregistrée** (`conformite.ecran`)

- Caisse 1280 × 800 · clair et sombre · `features/compliance/ComplianceScreen.tsx`
- Suite : `role=button[name="Lancer l’audit"]` vers 15.07
- État « clé de signature manquante » — Conformité (`conformite.sans-cle`) · Caisse 1280 × 800 · `features/compliance/ComplianceScreen.tsx`
- État « création d’une clé (dialogue, décision provisoire) » — Conformité (`conformite.creer-cle`) · Caisse 1280 × 800 · `features/compliance/ComplianceScreen.tsx`, `features/Provisional.tsx`
  - Retour : `role=dialog >> role=button[name="Annuler"s]` vers `conformite.sans-cle`
- État « création de clé en échec » — Conformité (`conformite.cle-echec`) · Caisse 1280 × 800 · `features/compliance/ComplianceScreen.tsx`

**15.07 Conformité — audit de la chaîne conforme** (`conformite.audit`)

- Caisse 1280 × 800 · `features/compliance/AuditPanel.tsx`
- Suite : automatique vers 15.08
- État « point à vérifier (horloge reculée) » — Conformité (`conformite.audit-alerte`) · Caisse 1280 × 800 · `features/compliance/AuditPanel.tsx`
- État « détail technique d’un contrôle » — Conformité (`conformite.audit-detail`) · Caisse 1280 × 800 · `features/compliance/AuditPanel.tsx`

### Clôtures de période

**15.08 Conformité — périodes à clôturer (décision provisoire)** (`conformite.clotures`)

- Caisse 1280 × 800 · `features/compliance/ClosuresPanel.tsx`
- Suite : `role=button[name=/^Clôturer le mois/] >> nth=0` vers 15.09
- État « aucune période terminée à clôturer » — Conformité (`conformite.clotures-aucune`) · Caisse 1280 × 800 · `features/compliance/ClosuresPanel.tsx`

**15.09 Conformité — clôture du mois (dialogue)** (`conformite.cloturer`)

- Caisse 1280 × 800 · `features/compliance/ClosuresPanel.tsx`
- Suite : `role=dialog >> role=button[name=/^Clôturer le mois/]` vers 15.10
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 15.08

**15.10 Conformité — mois clôturé** (`conformite.cloture-faite`)

- Caisse 1280 × 800 · `features/compliance/ClosuresPanel.tsx`
- Suite : automatique vers 15.11

### Historique et journal

**15.11 Conformité — historique des clôtures** (`conformite.historique`)

- Caisse 1280 × 800 · `features/compliance/ClosureHistory.tsx`
- Suite : `[data-testid="closure-history"] >> role=button >> nth=0` vers 15.12
- Suite : automatique vers 15.13
- État « aucune clôture » — Conformité (`conformite.historique-vide`) · Caisse 1280 × 800 · `features/compliance/ClosureHistory.tsx`

**15.12 Conformité — détail d’un Z (dialogue)** (`conformite.z-detail`)

- Caisse 1280 × 800 · `features/compliance/ClosureHistory.tsx`
- Retour : `role=dialog >> role=button[name="Fermer"s]` vers 15.11

**15.13 Conformité — journal technique** (`conformite.journal`)

- Caisse 1280 × 800 · `features/compliance/TechJournal.tsx`
- Suite : automatique vers 15.14
- État « aucune entrée sur la période » — Conformité (`conformite.journal-vide`) · Caisse 1280 × 800 · `features/compliance/TechJournal.tsx`

### Archives

**15.14 Conformité — archives mensuelles (décision provisoire)** (`conformite.archives`)

- Caisse 1280 × 800 · `features/compliance/ArchivesPanel.tsx`, `features/compliance/archives.ts`
- Suite : `role=button[name=/^Télécharger/] >> nth=0` vers 15.15
- État « aucune archive » — Conformité (`conformite.archives-vide`) · Caisse 1280 × 800 · `features/compliance/ArchivesPanel.tsx`, `features/compliance/archives.ts`
- État « archives hors ligne » — Conformité (`conformite.archives-hors-ligne`) · Caisse 1280 × 800 · `features/compliance/ArchivesPanel.tsx`, `features/compliance/archives.ts`
- État « accès aux archives refusé » — Conformité (`conformite.archives-refus`) · Caisse 1280 × 800 · `features/compliance/ArchivesPanel.tsx`, `features/compliance/archives.ts`

**15.15 Conformité — archive téléchargée** (`conformite.archive-telechargee`)

- Caisse 1280 × 800 · `features/compliance/ArchivesPanel.tsx`, `features/compliance/archives.ts`

## 16. Restauration

### Restaurer un poste

**16.01 Premier démarrage — restaurer depuis la sauvegarde** (`restauration.entree`)

- Caisse 1280 × 800 · `features/restore/RestoreEntry.tsx`, `features/sync/FirstRunScreen.tsx`
- Suite : `role=button[name="Restaurer ce poste depuis la sauvegarde"]` vers 16.02

**16.02 Restauration — association au serveur (décision provisoire)** (`restauration.formulaire`)

- Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`, `features/sync/PairingForm.tsx`
- Suite : `role=button[name="Associer cet appareil"s]` vers 16.03
- Retour : `role=button[name="Retour à l’association normale"s]` vers 16.01

**16.03 Restauration — récupération en cours** (`restauration.lecture`)

- Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`
- Suite : automatique vers 16.04
- État « récupération en échec, réessayer » — Restauration (`restauration.lecture-echec`) · Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`
- État « conflit avec le serveur » — Restauration (`restauration.conflit`) · Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`

**16.04 Restauration — contenu récupéré et audit conforme** (`restauration.resume`)

- Caisse 1280 × 800 · clair et sombre · `features/restore/RestoreScreen.tsx`
- Suite : `role=combobox >> nth=0` vers 16.05
- État « sauvegarde altérée : audit non conforme » — Restauration (`restauration.bloque`) · Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`

**16.05 Restauration — poste remplacé noté au journal** (`restauration.remplace`)

- Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`
- Suite : `role=button[name="Enregistrer ce choix"s]` vers 16.06

**16.06 Restauration — poste restauré, continuer** (`restauration.fin`)

- Caisse 1280 × 800 · `features/restore/RestoreScreen.tsx`

## 17. Synchronisation

### État de synchronisation

**17.01 Réglages — synchronisation à jour** (`synchronisation.a-jour`)

- Caisse 1280 × 800 · clair et sombre · `features/sync/SyncPanel.tsx`
- Suite : `role=navigation >> role=button[name="Vente"s]` vers 17.02
- Suite : `role=button[name="Dissocier"s]` vers 17.04

**17.02 Vente — hors ligne, événements en attente (la vente continue)** (`synchronisation.vente-hors-ligne`)

- Caisse 1280 × 800 · `App.tsx`, `app/sync.tsx`
- Suite : `role=navigation >> role=button[name="Réglages"]` vers 17.03
- État « vente sur un appareil dissocié » — Vente (`synchronisation.non-configure`) · Caisse 1280 × 800 · `App.tsx`

**17.03 Réglages — hors ligne** (`synchronisation.hors-ligne`)

- Caisse 1280 × 800 · `features/sync/SyncPanel.tsx`
- État « envoi en échec » — Réglages (`synchronisation.echec`) · Caisse 1280 × 800 · `features/sync/SyncPanel.tsx`

**17.04 Réglages — appareil dissocié, formulaire d’association** (`synchronisation.dissocie`)

- Caisse 1280 × 800 · `features/sync/SyncPanel.tsx`, `features/sync/PairingForm.tsx`

## 18. Réglages

### Utilisateurs

**18.01 Réglages — thème et utilisateurs** (`reglages.ecran`)

- Caisse 1280 × 800 · clair et sombre · `features/settings/SettingsScreen.tsx`
- Suite : `role=button[name="Nouvel utilisateur"]` vers 18.02
- Suite : `role=switch[name="Thème sombre"]` vers 18.05
- Suite : automatique vers 18.06
- État « plusieurs utilisateurs » — Réglages (`reglages.equipe`) · Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`
- État « jeu d’essai chargé, comptes d’accès, photos en cours d’envoi » — Réglages (`reglages.essai-charge`) · Caisse 1280 × 800 · `features/settings/TrialDatasetPanel.tsx`, `features/settings/TrialPhotosSender.tsx`, `features/settings/pilotFixtures.ts`
- État « une section qui ne s’affiche plus » — Écran en erreur (`reglages.panne`) · Caisse 1280 × 800 · `features/compliance/ErrorBoundary.tsx`

**18.02 Réglages — nouvel utilisateur** (`reglages.nouveau`)

- Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`
- Suite : `role=textbox[name="Nom"]` vers 18.03
- Retour : `role=button[name="Annuler"s]` vers 18.01
- État « changer le code PIN » — Réglages (`reglages.code`) · Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`
  - Retour : `role=button[name="Annuler"s]` vers 18.01

**18.03 Réglages — utilisateur renseigné** (`reglages.saisi`)

- Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`
- Suite : `[data-testid="user-form"] >> role=button[name=/^Créer/]` vers 18.04
- État « nom manquant » — Réglages (`reglages.erreur-nom`) · Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`
- État « code PIN trop court » — Réglages (`reglages.erreur-code`) · Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`

**18.04 Réglages — utilisateur créé** (`reglages.cree`)

- Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`

**18.05 Réglages — thème sombre activé** (`reglages.sombre`)

- Caisse 1280 × 800 · `features/settings/SettingsScreen.tsx`, `app/theme.ts`
- Suite : `role=switch[name="Thème sombre"]` vers 18.01

### Associer un mobile

**18.06 Réglages — associer un mobile (décision provisoire)** (`reglages.mobile`)

- Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- Suite : `[data-testid="mobile-setup"] >> role=button[name=/QR/]` vers 18.07
- Suite : automatique vers 18.08
- État « code demandé au serveur » — Réglages (`reglages.mobile-attente`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`

**18.07 Réglages — QR de configuration et compte à rebours** (`reglages.mobile-qr`)

- Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « texte de configuration copié » — Réglages (`reglages.mobile-copie`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « copie impossible » — Réglages (`reglages.mobile-copie-echec`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « code expiré » — Réglages (`reglages.mobile-expire`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « serveur injoignable » — Réglages (`reglages.mobile-hors-ligne`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « appareil non autorisé » — Réglages (`reglages.mobile-refus`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « erreur du serveur » — Réglages (`reglages.mobile-erreur`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`
- État « caisse non associée » — Réglages (`reglages.mobile-dissocie`) · Caisse 1280 × 800 · `features/settings/MobileSetupPanel.tsx`

### À propos

**18.08 Réglages — version et construction (décision provisoire)** (`reglages.a-propos`)

- Caisse 1280 × 800 · `features/settings/AboutPanel.tsx`, `app/version.ts`
- État « informations copiées » — Réglages (`reglages.a-propos-copie`) · Caisse 1280 × 800 · `features/settings/AboutPanel.tsx`

## 19. Boutique en ligne

### Produits

**19.01 Boutique en ligne — produits, rien de publié** (`boutique.produits`)

- Caisse 1280 × 800 · clair et sombre · `features/storefront/ProductsTab.tsx`
- Suite : `role=switch[name="Publier Lentilles vertes 500 g"]` vers 19.02
- Suite : `role=button[name="Bannières"s]` vers 19.04
- Suite : `role=button[name="Offres"s]` vers 19.08
- Suite : `role=button[name="Retrait"s]` vers 19.12
- Suite : `role=button[name="Aperçu"s]` vers 19.13
- État « aucun produit trouvé » — Boutique en ligne (`boutique.recherche-vide`) · Caisse 1280 × 800 · `features/storefront/ProductsTab.tsx`
- État « aucun produit au catalogue » — Boutique en ligne (`boutique.produits-vide`) · Caisse 1280 × 800 · `features/storefront/ProductsTab.tsx`
- État « magasin d’essai : photos à envoyer » — Boutique en ligne (`boutique.photos`) · Caisse 1280 × 800 · `features/settings/TrialPhotosSender.tsx`, `features/settings/trialPhotos.ts`
- État « magasin d’essai : envoi des photos en cours » — Boutique en ligne (`boutique.photos-envoi`) · Caisse 1280 × 800 · `features/settings/TrialPhotosSender.tsx`, `features/settings/trialPhotos.ts`
- État « magasin d’essai : envoi arrêté par une erreur » — Boutique en ligne (`boutique.photos-echec`) · Caisse 1280 × 800 · `features/settings/TrialPhotosSender.tsx`, `features/settings/trialPhotos.ts`
- État « caisse non associée : rien n’est publié » — Boutique en ligne (`boutique.non-associe`) · Caisse 1280 × 800 · `features/storefront/StorefrontScreen.tsx`

**19.02 Boutique en ligne — produits publiés** (`boutique.publie`)

- Caisse 1280 × 800 · `features/storefront/ProductsTab.tsx`
- Suite : `role=button[name="Modifier Lentilles vertes 500 g"]` vers 19.03

**19.03 Boutique en ligne — fiche en ligne d’un produit** (`boutique.fiche`)

- Caisse 1280 × 800 · `features/storefront/ProductsTab.tsx`, `features/storefront/ImagePicker.tsx`
- Retour : `role=button[name="Fermer"s]` vers 19.02
- État « photo envoyée » — Boutique en ligne (`boutique.fiche-photo`) · Caisse 1280 × 800 · `features/storefront/ImagePicker.tsx`
- État « envoi de photo en échec » — Boutique en ligne (`boutique.fiche-photo-erreur`) · Caisse 1280 × 800 · `features/storefront/ImagePicker.tsx`

### Bannières

**19.04 Boutique en ligne — aucune bannière** (`boutique.bannieres-vide`)

- Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`
- Suite : `role=button[name="Nouvelle bannière"]` vers 19.05

**19.05 Boutique en ligne — nouvelle bannière** (`boutique.banniere`)

- Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`, `features/storefront/ImagePicker.tsx`
- Suite : `role=button[name="Enregistrer la bannière"s]` vers 19.06
- Retour : `role=button[name="Annuler"s]` vers 19.04
- État « titre manquant » — Boutique en ligne (`boutique.banniere-erreur`) · Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`

**19.06 Boutique en ligne — bannière en ligne** (`boutique.bannieres`)

- Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`
- Suite : `role=button[name=/^Retirer la bannière/]` vers 19.07
- État « bannières en ligne, programmée, terminée et inactive » — Boutique en ligne (`boutique.bannieres-etats`) · Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`
- État « bannière retirée, gardée dans l’historique » — Boutique en ligne (`boutique.banniere-retiree`) · Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`

**19.07 Boutique en ligne — retirer une bannière (dialogue)** (`boutique.banniere-retirer`)

- Caisse 1280 × 800 · `features/storefront/BannersTab.tsx`, `features/storefront/period.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 19.06

### Offres

**19.08 Boutique en ligne — aucune offre (décision provisoire)** (`boutique.offres-vide`)

- Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`, `features/Provisional.tsx`
- Suite : `role=button[name="Nouvelle offre"]` vers 19.09

**19.09 Boutique en ligne — nouvelle offre panier** (`boutique.offre`)

- Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`
- Suite : `role=button[name="Enregistrer l’offre"s]` vers 19.10
- Retour : `role=button[name="Annuler"s]` vers 19.08
- État « nouvelle offre en pourcentage » — Boutique en ligne (`boutique.offre-remise`) · Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`
- État « champs manquants » — Boutique en ligne (`boutique.offre-erreur`) · Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`
- État « alerte de marge sous l’objectif » — Boutique en ligne (`boutique.offre-marge`) · Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`

**19.10 Boutique en ligne — offre enregistrée** (`boutique.offres`)

- Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`
- Suite : `role=button[name=/^Retirer l’offre/]` vers 19.11

**19.11 Boutique en ligne — retirer une offre (dialogue)** (`boutique.offre-retirer`)

- Caisse 1280 × 800 · `features/storefront/OffersTab.tsx`
- Retour : `role=dialog >> role=button[name="Annuler"s]` vers 19.10

### Retrait et aperçu

**19.12 Boutique en ligne — informations de retrait préremplies** (`boutique.retrait`)

- Caisse 1280 × 800 · `features/storefront/PickupTab.tsx`
- État « nom obligatoire » — Boutique en ligne (`boutique.retrait-erreur`) · Caisse 1280 × 800 · `features/storefront/PickupTab.tsx`
- État « informations enregistrées » — Boutique en ligne (`boutique.retrait-enregistre`) · Caisse 1280 × 800 · `features/storefront/PickupTab.tsx`

**19.13 Boutique en ligne — aperçu et adresse du site (décision provisoire)** (`boutique.apercu`)

- Caisse 1280 × 800 · `features/storefront/PreviewPanel.tsx`, `features/storefront/serverLinks.ts`
- État « aperçu sans adresse publique » — Boutique en ligne (`boutique.apercu-non-associe`) · Caisse 1280 × 800 · `features/storefront/PreviewPanel.tsx`
- État « copie du lien impossible » — Boutique en ligne (`boutique.apercu-copie-echec`) · Caisse 1280 × 800 · `features/storefront/PreviewPanel.tsx`

## 20. Mobile

### Associer le téléphone

**20.01 Configuration du mobile — caméra disponible** (`mobile.camera`)

- Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- Suite : `role=button[name="Scanner le QR de configuration"]` vers 20.02
- État « sans caméra : texte à coller » — Configuration du mobile (`mobile.premier`) · Mobile 390 × 844 · clair et sombre · `features/installer/MobileScan.tsx`, `features/sync/FirstRunScreen.tsx`
  - Suite : `role=textbox[name="Texte de configuration"]` vers 20.03

**20.02 Configuration du mobile — caméra ouverte, visée du QR** (`mobile.visee`)

- Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- Suite : automatique vers 20.03
- Retour : `role=button[name="Arrêter la caméra"s]` vers 20.01
- État « accès à la caméra refusé » — Configuration du mobile (`mobile.camera-refusee`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`

**20.03 Configuration du mobile — texte de configuration collé** (`mobile.saisi`)

- Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- Suite : `role=button[name="Configurer cet appareil"]` vers 20.04
- État « association en cours » — Configuration du mobile (`mobile.attente`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « serveur en http sur le réseau du magasin, avertissement provisoire » — Configuration du mobile (`mobile.lan`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`, `app/LanHttpNotice.tsx`
- État « code illisible » — Configuration du mobile (`mobile.qr-invalide`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « adresse non sécurisée refusée » — Configuration du mobile (`mobile.non-securise`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « code expiré ou déjà utilisé » — Configuration du mobile (`mobile.code-refuse`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « trop de tentatives » — Configuration du mobile (`mobile.bloque`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « serveur injoignable » — Configuration du mobile (`mobile.injoignable`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`
- État « QR d’un autre magasin » — Configuration du mobile (`mobile.autre-magasin`) · Mobile 390 × 844 · `features/installer/MobileScan.tsx`

### Réceptionner au téléphone

**20.04 Réception — accueil du téléphone : seule la réception est ouverte** (`mobile.reception`)

- Mobile 390 × 844 · clair et sombre · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`
- Suite : `role=button[name="Ouvrir la réception"]` vers 20.05
- État « autre section demandée depuis un téléphone » — Accès refusé (`mobile.refus`) · Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`

**20.05 Réception — livraison ouverte, en attente d’un scan** (`mobile.livraison`)

- Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`
- Suite : automatique vers 20.06
- Retour : `role=button[name="Retour aux réceptions"s]` vers 20.04

**20.06 Réception — article scanné, ligne à compléter** (`mobile.ligne`)

- Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`
- Suite : `role=textbox[name="N° de lot"]` vers 20.07
- Retour : `role=button[name="Annuler"s]` vers 20.05

**20.07 Réception — lot, date et prix saisis** (`mobile.ligne-saisie`)

- Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`
- Suite : `role=button[name="Confirmer la ligne"]` vers 20.08

**20.08 Réception — ligne ajoutée à la livraison** (`mobile.ligne-ajoutee`)

- Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`
- Suite : `role=button[name="Valider la réception"]` vers 20.09

**20.09 Réception — livraison validée** (`mobile.validee`)

- Mobile 390 × 844 · `features/receiving/ReceivingScreen.tsx`, `App.tsx`, `app/access.ts`

## États non reproduits

Ces états existent dans le code mais n’ont pas de cadre.

| État | Source | Raison |
| --- | --- | --- |
| Imprimante de tickets indisponible | `features/pos/SaleScreen.tsx` | La version web n’a pas d’imprimante (`devices.printer` est nul). |
| Conformité : clôture de période refusée | `features/compliance/ClosuresPanel.tsx` | Le bouton n’est actif que lorsque la clôture est acceptable. |
| Conformité : archives sur un appareil non associé | `features/compliance/ArchivesPanel.tsx` | Variante de texte du cadre « archives hors ligne ». |
| Restauration : contrôle en cours, événements refusés, échec d’écriture du remplacement | `features/restore/RestoreScreen.tsx` | États fugaces ou qui demandent une panne de la base locale. |
| Étiquettes : droit manquant | `features/labels/LabelsScreen.tsx` | La section n’est pas ouverte aux profils sans ce droit. |
| Photos d’essai : envoi annulé, toutes envoyées, caisse dissociée | `features/settings/TrialPhotosSender.tsx` | Mêmes composants que les cadres « photos », textes différents. |
| Jeu d’essai primeur chargé | `features/settings/TrialDatasetPanel.tsx` | Même écran que le jeu vrac chargé ; le chargement dure plusieurs minutes. |
| Jeu d’essai : chargement en échec | `features/settings/TrialDatasetPanel.tsx` | Demande une panne de la base locale en cours de chargement. |

## Anomalies relevées pendant l’inventaire

Constatées à l’écran ; aucune n’est corrigée par cette tâche.

1. Le compteur de quantité des retours (`RefundSelector`, design system) s’affiche en ovale surdimensionné.
2. À 390 px de large, la barre du haut est tronquée (nom du magasin, « Se déconnecter », état de synchronisation).
3. Les champs de date natifs suivent la langue du navigateur : en Chromium sans interface en français ils affichent le format américain.
