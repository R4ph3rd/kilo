# Kilo (nom de travail) : specs MVP, caisse et gestion pour épiceries de vrac et primeurs

Dec 1, 2026 · @Raphaël

L'MVP doit prouver trois choses en magasin : une réception qui crée la traçabilité sans ressaisie, une caisse qui s'adapte au stock réel, et des étiquettes dont le prix découle directement du colis fournisseur.

## Contexte et objectifs

GeskoPro est un logiciel de caisse SaaS positionné sur les épiceries et commerces de vrac. Ses fiches publiques ([appvizer](https://www.appvizer.fr/relation-client/pos/geskopro), [logiciels.pro](https://www.logiciels.pro/geskopro/)) mettent en avant l'ergonomie, la gestion du vrac et la certification LNE. Cette base fonctionnelle (encaissement, vrac, conformité) est supposée acquise. L'MVP ajoute trois différenciateurs.

Cible initiale : épiceries de vrac et primeurs indépendants, un seul point de vente, une à cinq personnes en magasin.

Objectifs mesurables proposés, à valider avec des commerçants pilotes :

- **Traçabilité** : 80 % des lignes de réception rapprochées automatiquement après quatre semaines d'usage. Une réception de 20 lignes saisie en moins de 5 minutes.
- **Caisse** : les 12 produits les plus vendus de la semaine accessibles en un tap depuis l'écran d'accueil. Aucun produit en rupture mis en avant.
- **Prix et étiquettes** : prix de vente calculé en moins de 10 secondes à partir d'un colis. Marge réelle supérieure ou égale à la marge cible après arrondi, dans 100 % des cas.

## Périmètre de l'MVP

L'MVP couvre le cycle complet réception, stock, vente, étiquette pour un seul magasin. Tout le reste attend la version suivante.

**Inclus**

- Réception fournisseur par scan, avec rapprochement et création de fiche produit
- Lots, DLC/DDM, origine, registre de traçabilité exportable, recherche descendante (lot vers ventes)
- Stock par produit et par lot, mouvements, inventaire simple
- Caisse tactile : vente à l'unité, au poids, au montant, vrac avec tare
- Grille de caisse dynamique (favoris calculés, arrivages, fin de stock)
- Calcul du prix de vente depuis le colis fournisseur et la marge cible
- Étiquettes de rayon et de pesée, file d'impression
- Encaissement espèces, CB (TPE autonome, saisie du montant), ticket, clôture journalière
- Fonctionnement hors ligne, sauvegarde et synchronisation cloud
- Conformité anti-fraude TVA (voir la section Conformité)

**Exclus (version suivante)**

- Multi-magasins, e-commerce, click and collect
- Étiquettes électroniques de rayon
- EDI et import automatique de bons de livraison
- Fidélité, comptes clients
- Comptabilité, export vers logiciels comptables (hors export CSV des ventes)
- Prévision de commande par IA
- Intégration TPE pilotée par la caisse

## Utilisateurs, matériel et contraintes terrain

La caisse doit rester utilisable sans connexion, ous la pression de la file d'attente.

| Rôle | Usage principal | Appareil |
| --- | --- | --- |
| Gérant | Paramétrage, prix, marges, registre, statistiques | PC ou tablette |
| Employé de caisse | Encaissement, pesée, impression d'étiquettes | Écran tactile de caisse |
| Réceptionnaire | Scan des colis, saisie lot et DLC | Tablette ou téléphone avec scanner |

Matériel à supporter dès l'MVP :

- Scanner code-barres USB ou Bluetooth (mode clavier HID)
- Balance homologuée reliée en USB ou série. Le logiciel reçoit uniquement le poids stabilisé et ne le modifie jamais.
- Imprimante de tickets ESC/POS et tiroir-caisse
- Imprimante d'étiquettes (Brother QL, Dymo, Zebra ou TSC) via pilote système, ZPL natif en version suivante
- TPE autonome, le vendeur saisit le montant. Aucune intégration en MVP.

Contraintes :

- Hors ligne complet : vente, réception, impression. La synchronisation reprend au retour du réseau.
- Ticket validé en moins de 3 secondes après le dernier scan.
- Ajout d'une ligne de vente en moins de 300 ms.
- Interface lisible à 60 cm sur écran 15 pouces, cibles tactiles d'au moins 48 px.

## Architecture technique recommandée

Une application locale-first : la caisse lit et écrit dans une base SQLite sur le poste, et un serveur cloud assure sauvegarde, synchronisation et back-office distant. C'est la seule façon de garantir une caisse qui ne tombe jamais avec le réseau.

| Couche | Choix | Raison |
| --- | --- | --- |
| Client caisse | Application de bureau Tauri, UI React + TypeScript | Accès direct à l'USB, au port série et à l'impression, là où le navigateur est limité (WebUSB et WebSerial instables) |
| Données locales | SQLite en mode WAL | Fiable hors ligne, transactions atomiques par ticket |
| Serveur | Node.js (Fastify) + PostgreSQL | Même langage que le client, schéma partagé |
| Synchronisation | Journal d'événements append-only, rejoué des deux côtés | Les ventes et mouvements de stock sont des événements immuables, ce qui sert aussi l'inaltérabilité exigée par la loi anti-fraude |
| Enrichissement produit | API Open Food Facts, puis saisie manuelle | Nom, marque, allergènes et origine préremplis à partir d'un GTIN |
| Calculs analytiques | Jobs Python ou SQL planifiés (nuit et après chaque réception) | Scores de la caisse dynamique, hors du chemin critique de vente |
| Impression | Gabarits HTML/CSS rendus en image ou PDF | Un seul gabarit pour l'écran, le PDF et l'imprimante |

Principes :

1. Chaque écriture métier (réception, vente, correction de stock, changement de prix) est un événement horodaté et chaîné par empreinte. Le stock et les lots sont des projections de ces événements.
2. Une vente ne dépend jamais d'un appel réseau.
3. Les prix imprimés sont figés dans un instantané : modifier un prix ne réécrit pas les étiquettes ni les tickets passés.
4. Les règles de calcul (prix, scores) vivent dans un module TypeScript pur, testé unitairement, partagé entre client et serveur.

## Modèle de données

Le pivot du modèle est le lot : toute vente consomme un lot, ce qui permet de remonter d'un lot fournisseur à chaque ticket concerné. Un même produit vendu a donc plusieurs références d'achat (une par fournisseur et par conditionnement).

| Entité | Rôle | Champs clés |
| --- | --- | --- |
| supplier | Fournisseur | nom, SIRET, délai de livraison |
| product | Fiche produit vendue | nom, catégorie, unité de vente (kg, pièce), TVA, allergènes, origine par défaut, DLC type |
| supplier\_product | Référence d'achat | fournisseur, product, code fournisseur, GTIN, conditionnement (colis de 10 kg, carton de 12), prix d'achat HT |
| code\_alias | Codes reconnus au scan | code brut, type (EAN-13, GS1-128, DataMatrix, QR), vers supplier\_product |
| delivery et delivery\_line | Réception | fournisseur, n° de bon, date, lignes (quantité de colis, poids net, prix) |
| lot | Unité de traçabilité | product, supplier\_product, n° de lot (ou lot interne), DLC ou DDM, origine, date de réception, quantité restante |
| container | Bac ou trémie de vrac | code QR du bac, produit courant |
| container\_fill | Remplissage d'un bac | container, lot, date, quantité |
| stock\_event | Mouvement immuable | type (réception, vente, perte, inventaire), lot, quantité signée, horodatage |
| price\_rule | Règle de marge | portée (produit, catégorie, défaut), taux de marque cible, marge plancher, pas d'arrondi, freinte |
| price\_snapshot | Prix en vigueur | product, coût de revient, prix TTC, prix au kilo, date, origine du calcul |
| sale et sale\_line | Ticket | lignes, quantité, prix figé, lot alloué (FEFO), mode de paiement |
| pos\_layout et pos\_tile | Grille de caisse | zone (épinglée, dynamique, catalogue), produit, position, score, raison d'affichage |
| label\_template et print\_job | Étiquettes | gabarit, produit, prix figé, statut d'impression |

Règle d'allocation : à la vente, le système puise dans le lot dont la DLC est la plus proche (FEFO), sans saisie du caissier. Pour le vrac, la vente puise dans le lot du dernier remplissage du bac.

## Module 1 : réception et traçabilité

Scanner un colis fournisseur doit suffire à identifier le produit, créer le lot et alimenter le registre. La saisie manuelle ne sert qu'aux informations que le code ne porte pas.

**Parcours de réception**

1. Le réceptionnaire ouvre une réception (fournisseur, n° de bon, date du jour préremplie).
2. Il scanne le code du colis. Le système décode le contenu (voir ci-dessous) et lance le rapprochement.
3. Une ligne préremplie s'affiche : produit, conditionnement, dernier prix d'achat. Le réceptionnaire confirme ou corrige la quantité de colis, le lot, la DLC ou DDM, l'origine, le prix.
4. À la validation : création des lots, mouvements de stock, mise à jour du prix d'achat, recalcul du prix de vente proposé, ajout des étiquettes à la file d'impression.

**Décodage du code scanné**

- EAN-13 ou GTIN : identifiant produit seul.
- GS1-128 ou GS1 DataMatrix : identifiants d'application lus automatiquement, GTIN (01), lot (10), DLC (15 ou 17), poids net (310x). Lot, DLC et poids sont alors préremplis.
- Code fournisseur propriétaire, QR ou code interne : stocké comme alias après la première association manuelle.
- Colis sans code lisible : recherche par nom, ou création directe d'une fiche.

**Cascade de rapprochement** (arrêt à la première correspondance)

1. Code exact dans code\_alias pour ce fournisseur.
2. GTIN identique sur une référence d'achat d'un autre fournisseur : le produit est reconnu, une nouvelle référence d'achat est créée pour ce fournisseur après confirmation.
3. GTIN trouvé dans Open Food Facts : fiche préremplie (nom, marque, allergènes, origine) à valider.
4. Aucune correspondance : formulaire de création minimal (nom, catégorie, unité de vente, TVA). Le code scanné est enregistré comme alias dès la validation, le colis suivant sera reconnu.

Un même GTIN avec deux conditionnements (sac de 5 kg et de 25 kg) donne deux références d'achat distinctes : le système demande le conditionnement quand le code ne le porte pas.

**Règles de lot**

- Produit emballé : lot et DLC ou DDM obligatoires, bloquants à la validation.
- Primeur sans numéro de lot : lot interne généré (date, fournisseur, produit). Origine, catégorie et calibre saisis ou repris de la dernière réception.
- Vrac : le contenu d'un colis est versé dans un bac. L'employé scanne le code QR du bac puis le colis, ce qui crée un remplissage rattaché au lot. Cette pratique est celle des outils spécialisés comme [BULK Pilot](https://apps.apple.com/qa/app/bulk-pilot/id6747969498).
- Un bac vidé puis rempli avec un nouveau lot clôt le précédent à la date du remplissage.

**Registre et rappels**

- Registre consultable par produit, fournisseur, lot et période, export PDF et CSV pour un contrôle.
- Recherche descendante : depuis un lot, liste des ventes et des dates concernées, avec les quantités restantes en stock et en bac.
- Recherche montante : depuis un produit vendu un jour donné, lot et fournisseur d'origine.
- Alerte quotidienne des lots dont la DLC arrive à J-3 (seuil réglable).

## Module 2 : caisse dynamique

L'écran de vente réorganise une partie de sa grille selon le stock, les arrivages et les ventes passées. La zone qui bouge est séparée de la zone que l'employé connaît par cœur.

**Trois zones**

- **Épinglée** : tuiles placées par le gérant, jamais déplacées automatiquement. Elle garantit que les gestes appris restent valables.
- **Dynamique** : 12 à 18 tuiles calculées, en haut de l'écran. Chaque tuile affiche la raison de sa présence (Top ventes, Nouvel arrivage, À écouler).
- **Catalogue** : navigation par catégories et recherche, toujours disponible.

**Score d'une tuile dynamique**

```
score = 0,5 × popularité + 0,3 × arrivage + 0,2 × écoulement
```

- Popularité : quantité vendue sur 14 jours, pondérée plus fortement sur les 3 derniers jours, normalisée de 0 à 1 dans la catégorie. Tient compte du jour de la semaine quand l'historique dépasse 8 semaines.
- Arrivage : 1 le jour de la réception, décroissance linéaire jusqu'à 0 après 72 heures.
- Écoulement : montée de 0 à 1 quand la DLC du lot courant passe sous le seuil de la catégorie (J-3 pour le frais, J-10 pour le sec).

Les poids sont des paramètres de magasin, valeurs initiales à affiner pendant le pilote.

**Règles liées au stock**

- Stock nul : tuile retirée de la zone dynamique, grisée dans le catalogue avec la mention « Rupture ». La vente reste possible sur confirmation (stock théorique parfois faux).
- Stock bas (sous le seuil du produit ou sous 1 jour de vente moyenne) : badge d'avertissement sur la tuile.
- Un produit en rupture n'occupe jamais une place de tête.

**Stabilité de la grille**

- Recalcul à l'ouverture de la caisse, après chaque réception validée et chaque nuit.
- Application des changements uniquement quand aucun ticket n'est en cours. Une tuile ne change jamais de place pendant une vente.
- Démarrage à froid : moins de 14 jours d'historique, la popularité est remplacée par l'ordre des arrivages et l'épinglage manuel.

**Modes de vente**

- Unité : tap sur la tuile ou scan, quantité modifiable.
- Poids : le poids stabilisé de la balance s'applique au prix au kilo, le total s'affiche en grand.
- Vrac avec tare : sélection du contenant (tare enregistrée) ou saisie de la tare, poids net calculé.
- Montant libre sur une catégorie, pour les ventes sans référence.
- Scan d'une étiquette de pesée (EAN-13 à prix ou poids intégré) : ligne créée sans pesée.

**Fonctions de caisse minimales** : remise en pourcentage ou montant, annulation de ligne, mise en attente de ticket, retour, ticket imprimé ou non, clôture journalière (Z), ouverture et fermeture de tiroir.

## Module 3 : étiquettes et calcul des prix

Le prix de vente se déduit du colis fournisseur, de la freinte attendue et de la marge cible. Le gérant valide, le système n'applique jamais un prix seul.

**Formules**

```latex
C = \frac{P_{colis} \times (1 + f_{approche})}{Q_{net} \times (1 - p)}

PV_{HT} = \frac{C}{1 - m} \qquad PV_{TTC} = PV_{HT} \times (1 + t)
```

C est le coût de revient par kilo ou par pièce, P le prix du colis HT, f les frais d'approche (transport, consigne), Q la quantité nette du colis, p la freinte (perte attendue), m le taux de marque cible (marge divisée par le prix de vente HT), t la TVA. Le résultat est ensuite arrondi au pas du magasin (0,05 € ou 0,10 €), toujours vers le haut.

| Exemple | Lentilles (vrac) | Tomates (primeur) |
| --- | --- | --- |
| Colis | 10 kg à 38,00 € HT | 6 kg à 14,40 € HT |
| Freinte | 2 % | 8 % |
| Coût de revient | 3,88 €/kg | 2,61 €/kg |
| Marque cible | 35 % | 30 % |
| TVA | 5,5 % | 5,5 % |
| Prix calculé TTC | 6,29 €/kg | 3,93 €/kg |
| Prix arrondi | 6,30 €/kg | 3,95 €/kg |
| Marque réelle après arrondi | 35,1 % | 30,3 % |

**Règles de marge**

- Hiérarchie : règle du produit, puis de la catégorie, puis défaut du magasin.
- Marge plancher par règle. Un prix inférieur au plancher est refusé à l'enregistrement, avec le prix minimal affiché.
- À chaque réception, si le coût de revient change de plus de 3 %, le système propose un nouveau prix et le place dans une file « prix à valider ». Le gérant accepte, ajuste ou ignore.
- Un lot en cours de vente garde son prix tant que le gérant n'a pas validé le nouveau.
- Historique complet des coûts et des prix, avec la marge réelle par produit et par semaine.

**Types d'étiquettes de l'MVP**

| Type | Contenu | Déclencheur |
| --- | --- | --- |
| Rayon ou bac | Nom, origine, prix TTC au kilo ou à la pièce, allergènes, code QR du bac | Prix validé, remplissage de bac |
| Pesée | Nom, poids net, prix au kilo, prix à payer, DLC, lot, code EAN-13 à prix intégré | Pesée en caisse ou en rayon |
| Produit reconditionné | Nom, poids net, prix, prix au kilo, DLC, lot, ingrédients et allergènes | Réception avec reconditionnement |

**Impression**

- File d'impression unique : chaque réception validée et chaque prix validé y ajoute les étiquettes à refaire. L'employé imprime en un tap.
- Gabarits paramétrables : taille de papier, polices, logo, champs affichés. Trois gabarits livrés par défaut.
- Chaque étiquette imprimée conserve son instantané de prix, pour retrouver ce qui était affiché en cas de litige.

## Conformité réglementaire

La certification de la caisse est le principal risque calendaire : un commerçant ne peut pas utiliser un logiciel d'encaissement non conforme. Elle doit démarrer en parallèle du développement. Les points ci-dessous sont un cadrage technique à faire valider par un organisme de certification ou un juriste.

| Sujet | Exigence | Conséquence dans l'MVP |
| --- | --- | --- |
| Loi anti-fraude TVA | Depuis le 1er janvier 2018, les commerçants doivent utiliser un logiciel de caisse inaltérable, sécurisé, archivé et conservé ([Capterra](https://www.capterra.fr/blog/335/top-8-logiciels-de-caisse-gratuits)). La preuve passe par une certification (NF525) ou une attestation individuelle de l'éditeur. | Journal d'événements chaîné, tickets non modifiables, clôtures journalières et mensuelles, archivage fiscal, traçage des corrections |
| Traçabilité alimentaire | Le règlement européen 178/2002 (art. 18) impose d'identifier les fournisseurs et les informations de chaque produit, dont DLC ou DDM et numéro de lot ([note de la préfecture du Rhône](https://www.rhone.gouv.fr/index.php/contenu/telechargement/46327/256565/file/Note%20Reglementation%20Fromagerie%20Aout2022.pdf)) | Registre du module 1, export sur demande de l'administration |
| Métrologie | Une balance utilisée pour la vente doit être homologuée et vérifiée | Le logiciel lit le poids et ne le recalcule ni ne l'arrondit. Seul le prix est calculé. |
| Information sur les prix | Prix de vente et prix à l'unité de mesure affichés, prix au kilo ou au litre en vrac | Champ prix au kilo obligatoire sur chaque gabarit d'étiquette |
| Allergènes | Information obligatoire, y compris pour les produits non préemballés | Champ allergènes requis sur la fiche produit, repris sur l'étiquette de bac |
| Données personnelles | Aucun compte client en MVP | Pas de données personnelles hors comptes utilisateurs du magasin |

La durée de conservation du registre de traçabilité et des archives fiscales reste à confirmer auprès de l'organisme de certification. En attendant, aucune suppression de données n'est possible dans l'application.

## Plan de livraison et critères d'acceptation

L'MVP se livre en six phases, soit environ 20 semaines, avec un pilote dans deux magasins en fin de parcours. Les durées sont des estimations pour une petite équipe, à recaler après la phase 0.

| Phase | Durée | Contenu | Critère de sortie |
| --- | --- | --- | --- |
| 0. Terrain et fondations | 2 sem. | Visites de 5 commerçants, photo et scan de 100 colis réels, choix balance et imprimante, démarrage de la certification | Taux de colis avec code lisible connu, matériel figé |
| 1. Socle et réception | 4 sem. | Données, synchronisation, authentification, réception, lots, registre, recherche descendante | Une réception de 20 lignes saisie en moins de 5 min |
| 2. Caisse | 4 sem. | Vente unité et poids, balance, tare, ticket, paiements, hors ligne, clôture Z | Une journée de vente réelle rejouée sans écart de caisse |
| 3. Prix et étiquettes | 3 sem. | Règles de marge, file de prix à valider, trois gabarits, impression | Marge réelle ≥ marge cible après arrondi sur le jeu de test |
| 4. Caisse dynamique et conformité | 3 sem. | Zones et scores, règles de stock, durcissement anti-fraude, export du registre | Audit de conformité sans écart bloquant |
| 5. Pilote | 4 sem. | Deux magasins (un vrac, un primeur), suivi quotidien | Objectifs de la section Contexte atteints sur 4 semaines |

**Critères d'acceptation transverses**

- Zéro perte de vente lors d'une coupure réseau de 4 heures.
- Un lot rappelé fournit la liste des ventes concernées en moins de 30 secondes.
- Aucun ticket ni événement de stock modifiable après validation, vérifié par test automatique sur la chaîne d'empreintes.
- Tests de non-régression sur le module de calcul des prix avec au moins 50 cas, dont arrondis, freinte nulle et changement de TVA.
- Sauvegarde cloud restaurée avec succès lors d'un test sur un poste vierge.

## Questions ouvertes

- [ ] Certification : passer par une certification NF525 complète ou par l'attestation individuelle de l'éditeur ? Coût et délai à chiffrer avant la phase 1.
- [ ] Part des colis fournisseurs portant un code GS1 lisible (lot et DLC inclus). Elle détermine le taux de rapprochement réaliste, à mesurer en phase 0.
- [ ] Modèles de balance cibles et protocole de communication (une seule marque en MVP ?).
- [ ] Client lourd (Tauri ou Electron) ou application web installable : le choix dépend du matériel des magasins pilotes.
- [ ] Modèle commercial : abonnement par poste, location du matériel, ou logiciel seul.
- [ ] Reconditionnement en vrac : quels magasins pilotes refont des sachets, et donc ont besoin de l'étiquette complète avec ingrédients ?
- [ ] Bac de vrac : un code QR par bac est-il acceptable pour les commerçants, ou faut-il une saisie par liste déroulante en alternative ?
- [ ] Pilotes : deux magasins identifiés, un vrac et un primeur ?
