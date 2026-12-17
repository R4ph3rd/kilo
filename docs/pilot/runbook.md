# Runbook du pilote Kilo

Public : le gérant du magasin pilote et la personne qui l'accompagne. Les écrans sont cités entre guillemets
français (« ... »). Installation du serveur : [install.md](install.md). Décisions fiscales et de sécurité encore
ouvertes : [../plans/post-mvp-checklist.md](../plans/post-mvp-checklist.md).

Les passages marqués **Décision provisoire** décrivent un comportement de remplacement, en attente de validation
après le MVP (référence entre parenthèses, par exemple F1 ou M5-3). Les libellés cités sont ceux de l'écran tel qu'il
est livré (paragraphe 9 pour le jeu d'essai).

Le pilote vise deux magasins (un vrac, un primeur) pendant quatre semaines, avec un suivi quotidien (paragraphe 12).

## 1. Avant l'ouverture (chaque matin)

1. **Synchronisation.** Réglages, rubrique « Synchronisation » : la ligne « État : synchronisé, 0 en attente »
   est l'état normal. « hors ligne » ou des ventes « en attente » ne bloquent pas la caisse (voir paragraphe 4) mais
   doivent disparaître dès que le serveur est joignable. Au besoin, « Synchroniser maintenant ».
2. **Serveur.** Depuis un poste : `curl http://<serveur>:3000/health` doit répondre `{"status":"ok"}`.
3. **Balance.** Poser la balance à vide : le poids affiché est stable et à zéro. Peser une masse connue. Kilo lit
   le poids stabilisé, ne le modifie ni ne l'arrondit jamais : un écart vient de la balance ou de sa tare, pas du
   logiciel. Message « Balance déconnectée : vérifiez le câble et l'alimentation » : contrôler le câble.
4. **Imprimantes.** Vérifier que la première vente imprime son ticket, et imprimer une étiquette depuis « Étiquettes ». Si l'impression échoue, le message demande de vérifier
   l'imprimante puis de réimprimer depuis la file : rien n'est perdu.
5. **Z de la veille.** À l'ouverture, un bandeau « Z du {jour} non fait » rappelle une journée à clôturer. La clôturer
   avant de vendre (paragraphe 2.4) : ses ventes restent dans son propre Z.
6. **Connexion.** Se connecter avec son nom et son code PIN (6 à 8 chiffres). Un PIN faux est compté ; après
   trop d'essais, l'écran se verrouille quelques secondes.
7. **Clé de signature.** Si l'écran affiche « Caisse bloquée : clé de signature indisponible », voir le
   paragraphe 8.

## 2. Routine de la journée

### 2.1 Ventes

- Scanner, toucher les produits épinglés ou de la zone dynamique, peser les produits au poids. Les prix des
  étiquettes et des tickets sont figés au moment de l'impression : un changement de prix ne modifie pas les
  tickets passés.
- Étiquette périmée au poids (« Étiquette périmée : prix actuel appliqué ») : la caisse facture le prix actuel,
  qui peut être plus élevé que celui imprimé. **Décision provisoire (F11).** Prévenir le client.
- Un ticket validé ne se modifie plus. Une erreur se corrige par un retour (écran « Retours »), qui crée une
  nouvelle écriture.
- La grille ne bouge pas tant qu'un ticket est ouvert.

### 2.2 Réception avec lot et DLC ou DDM

Écran « Réception » : démarrer la réception (fournisseur, numéro du bon de livraison), scanner chaque colis.
Pour chaque ligne, saisir le **numéro de lot** et la **date limite**, en choisissant **DLC** ou **DDM** (JJ/MM/AAAA).
Un produit préemballé sans lot ni date limite **bloque la validation** (« Date limite obligatoire (DLC ou DDM) »).
Pour un produit en vrac, ajouter la ligne puis scanner le bac à remplir. Objectif du pilote : 20 lignes en moins
de 5 minutes. Les lignes se rapprochent automatiquement après quelques semaines d'usage (objectif 80 %).

### 2.3 Étiquettes

Écran « Étiquettes » : la file se remplit après un changement de prix ou une réception. Un prix à valider dans
« Prix » débloque l'étiquette (« Validez le prix du produit : l'étiquette sera débloquée aussitôt »). Les étiquettes à
remplacer (« Étiquettes à remplacer ») s'impriment en une fois. Le prix proposé est arrondi vers le haut au pas du
magasin ; la marge réelle après arrondi reste au moins égale à la marge cible.

### 2.4 Z, à n'importe quelle heure

Écran « Clôture Z ». Le Z du jour peut être fait à toute heure ; il est définitif (« Clôturer la journée ? »,
bouton « Clôturer »). Il clôt la journée de Paris en cours : les ventes suivantes passent au jour suivant. Un jour
futur ne peut pas être clôturé, un jour sans vente non plus (« Aucune vente ce jour-là »). Compter les espèces,
saisir le fond de caisse et les montants demandés. En fin de pilote, un jour oublié se clôture le lendemain
avant de vendre.

## 3. Clôture mensuelle

Écran « Conformité », section « Clôtures mensuelles et annuelles ».

1. Attendre que le mois soit terminé et que **chaque jour avec des ventes ait son Z**.
2. Utiliser « Clôturer le mois {période} » puis confirmer : la clôture est signée et ne s'annule pas.
3. Un Z fait en retard **après** la clôture du mois est refusé. Un mois sans vente se clôture aussi : il compte
   dans les douze mois nécessaires à la clôture de l'année.
4. L'écran affiche « Z manquants : ... » ou « La période ... n'est pas terminée » quand la clôture est impossible.

**Décision provisoire (F1).** Ces règles sont celles en vigueur pour le pilote, en attente de validation.
À la clôture du mois, le serveur construit une archive signée par caisse (section « Archives mensuelles du serveur »,
téléchargeable) : en garder une copie avec la sauvegarde. **Décision provisoire (F6)** : une archive par caisse et
par mois, clé du serveur non chiffrée, durée de conservation à définir ; rien n'est jamais supprimé.

Une fois par mois, lancer aussi « Lancer l'audit » dans « Audit de la chaîne » : « Aucune anomalie bloquante » est
attendu. Voir aussi l'audit côté serveur (paragraphe 5).

## 4. Hors ligne

Vente, réception et impression d'étiquettes fonctionnent sans réseau. La seule étape qui demande une connexion
est la première association de la caisse. Pendant une coupure :

- la ligne de l'état indique « hors ligne » et le nombre d'éléments « en attente » grandit ;
- les tickets sont signés et numérotés localement, comme d'habitude ;
- les archives mensuelles du serveur affichent « Serveur injoignable » : sans conséquence pour la vente.

Au retour du réseau, l'envoi reprend seul (« synchronisation en cours » puis « synchronisé »). Ne pas vider le
navigateur ni réinitialiser le poste tant que des éléments sont « en attente » : ces données ne sont pas encore
sur le serveur. Critère du pilote : aucune vente perdue après une coupure de 4 heures.

Si le serveur reste arrêté plusieurs jours, continuer à vendre et faire les Z normalement ; prévenir
l'accompagnant du pilote.

## 5. Sauvegarde du serveur

**Décision provisoire (M5-3).** Format, fréquence, chiffrement et conservation sont des recommandations de départ,
en attente de validation. Kilo ne chiffre pas la sauvegarde et ne la copie pas hors du magasin : c'est à la
charge de l'exploitant.

### La commande

La sauvegarde exporte toutes les tables de Kilo (journal des événements, appareils, archives, clé de signature des
archives du serveur) dans un fichier unique, avec somme de contrôle. Aucun outil PostgreSQL externe n'est nécessaire.

```bash
cd kilo
pnpm --filter @kilo/server backup /var/backups/kilo/kilo-$(date +%F).jsonl
```

Points à connaître, vérifiés lors de la rédaction :

- La commande lit la même configuration que le serveur (variables d'environnement, puis `kilo-server.json` ou
  `KILO_CONFIG`) et se connecte avec le compte **`kilo_owner`** (`KILO_MIGRATION_DATABASE_URL` ou
  `migrationDatabaseUrl`), à défaut avec `KILO_DATABASE_URL`. Aucune variable à ajouter avec l'installation
  recommandée. (`$(date +%F)` ci-dessus est du shell Linux ou macOS ; sous Windows, écrire le nom du fichier à la
  main.)
- Le fichier est créé avec les droits `0600` et **n'est jamais écrasé** : un nom qui existe déjà est refusé. D'où la
  date dans le nom.
- Le dossier de destination doit exister. Sans argument, la commande répond une erreur d'usage (code de sortie 2).
- Codes de sortie : 0 réussi, 1 échec, 2 usage.
- Le fichier contient la clé privée de signature des archives du serveur et les empreintes des jetons des caisses.
  Le protéger comme la base elle-même.

### Fréquence et conservation recommandées (provisoire)

| Quoi | Recommandation |
| --- | --- |
| Fréquence | Une fois par jour, après le Z de fermeture ; en plus avant chaque mise à jour du serveur |
| Conservation locale | 30 jours glissants minimum, ne rien supprimer pendant le pilote |
| Copie hors du magasin | Obligatoire : un second support ou un stockage distant, hors de la machine du serveur |
| Chiffrement | À faire par l'exploitant (disque chiffré ou outil de son choix) : le fichier est en clair |
| Contrôle | Vérifier que le fichier est créé, non vide, et faire l'exercice de restauration ci-dessous avant la fin de la première semaine |

L'automatisation (tâche planifiée) est à mettre en place par l'accompagnant ; elle n'est pas fournie.

### Contrôle de l'intégrité côté serveur

```bash
curl -H "Authorization: Bearer <jeton administrateur>" http://<serveur>:3000/admin/stores/store-1/audit
```

Réponse attendue : `"ok":true`. Une réponse `"ok":false` : ne rien supprimer, rassembler les éléments du
paragraphe 13 et appeler le support.

## 6. Exercice de restauration sur un poste vierge

À faire une fois dans la première semaine, puis après chaque changement important. Il prouve que la sauvegarde
permet de repartir de zéro. Deux parties : le serveur, puis le poste de caisse.

### 6.1 Restaurer le serveur

1. Sur la machine du serveur (ou une machine de test), avoir PostgreSQL et les deux comptes `kilo_owner` et
   `kilo_app` (paragraphe 12 de install.md). **Les comptes doivent exister avant la restauration** : sinon la commande
   s'arrête avant d'écrire quoi que ce soit (code 5) et affiche les commandes à exécuter. Pour une installation
   volontaire à un seul compte, ajouter `--without-app-role` (les droits de `kilo_app` sont alors ignorés). Créer une base vide :

   ```bash
   sudo -u postgres psql -c "CREATE DATABASE kilo_restore OWNER kilo_owner" -c "GRANT CONNECT ON DATABASE kilo_restore TO kilo_app"
   sudo -u postgres psql -d kilo_restore -c "GRANT USAGE ON SCHEMA public TO kilo_app"
   ```

2. Restaurer le fichier :

   ```bash
   KILO_MIGRATION_DATABASE_URL='postgres://kilo_owner:<mot de passe>@localhost:5432/kilo_restore' \
     pnpm --filter @kilo/server restore /var/backups/kilo/kilo-2026-12-16.jsonl
   ```

   Résultat attendu : `restored from <fichier> (created <date>)` et le nombre de lignes par table. La commande vérifie
   le format, la somme de contrôle et les migrations, **refuse une base qui contient déjà des données de Kilo**
   (code 4, « Nothing was written » : rien n'est écrasé ni supprimé), insère tout dans une transaction, puis lance
   l'audit de la chaîne. Codes de sortie : 0 réussi, 1 sauvegarde invalide ou audit en échec, 2 usage, 3 erreur de
   base, 4 base non vide, 5 compte `kilo_app` absent (rien n'est écrit). Après un code 1 sur l'audit, les données insérées restent : ne pas continuer, appeler le
   support (M5-3).

3. Démarrer le serveur sur cette base (variables du paragraphe 10 de install.md, avec `kilo_restore`).
   Contrôle : `curl http://<serveur>:3000/v1/server-key` renvoie la même clé publique qu'avant. Les caisses déjà
   associées gardent leur jeton et se synchronisent sans nouvelle association.

### 6.2 Restaurer le poste de caisse

Sur un poste vierge (navigateur ou application neufs, sans données Kilo) :

1. Émettre un code d'association pour ce poste (jeton administrateur) :

   ```bash
   KILO_ADMIN_TOKEN='<jeton administrateur>' KILO_SERVER_URL='http://<serveur>:3000' \
     pnpm --filter @kilo/server pair -- --store store-1 --device caisse-1b --label "Caisse 1 (restaurée)"
   ```

2. Sur l'écran « Premier démarrage », toucher **« Restaurer ce poste depuis la sauvegarde »**. L'écran
   « Restaurer ce poste » suit quatre étapes : Association, Réception, Contrôle, Connexion.
3. Saisir l'adresse du serveur et le code. « Réception du magasin en cours » compte les événements reçus
   (« N événement(s) reçu(s) »). Si le réseau coupe, la réception reprend où elle s'est arrêtée (« Réessayer »).
4. « Contrôle de la chaîne » : en cas d'événements refusés, la connexion reste bloquée. Ne rien supprimer, rassembler
   les éléments du paragraphe 13 et appeler le support.
5. « Magasin restauré » affiche les produits, lots, lignes de stock, tickets et la dernière clôture. **Comparer ces
   chiffres avec ceux de la caisse d'origine ou du dernier rapport de stock.**
6. « Caisse remplacée » : indiquer quelle caisse ce poste remplace (ou « Aucune : nouvelle caisse »), puis
   « Enregistrer ce choix » : c'est inscrit au journal technique.
7. « Passer à la connexion » puis se connecter avec un utilisateur du magasin.

**Décision provisoire (M5-1).** Le poste restauré devient une **nouvelle caisse** avec sa propre clé de signature et
sa propre chaîne ; la chaîne de la caisse perdue s'arrête là où la copie du serveur s'arrête. Pour que la chaîne perdue
soit complète, la caisse d'origine doit avoir synchronisé avant la panne.

Noter la durée de l'exercice et les écarts éventuels dans le suivi (paragraphe 12).

## 7. Rappel de lot

Objectif : la liste des ventes concernées par un lot en moins de 30 secondes.

1. Écran « Registre » (« Registre de traçabilité »), onglet « Registre » : filtrer par « Numéro de lot » (ou par
   « Produit » et « Fournisseur »). Ouvrir le lot : le détail montre la réception, les versements dans les bacs,
   chaque « Vente », les pertes, la quantité vendue et « Reste en stock ».
2. Si l'on ne connaît que le produit et le jour (« recherche montante »), onglet « Recherche montante » : « Produit
   vendu », « Jour de vente », « Rechercher les lots ». Les ventes sans lot identifié sont comptées à part
   (« vendus sans lot identifié »).
3. « Exporter CSV » ou « Imprimer » pour la liste à remettre à l'autorité ou au fournisseur.
4. Retirer le stock restant : saisir une perte avec le motif « rappel » dans « Stock » (c'est une nouvelle écriture,
   rien ne s'efface). Un lot versé dans un bac : vider le bac et le noter dans le motif.

Mesurer le temps réel lors d'un exercice et le noter dans le suivi.

## 8. Caisse perdue ou remplacée, clé de signature perdue

**Décision provisoire (D-F5, F4, M5-1).** Chaque caisse a une clé de signature qui ne peut pas être exportée ni
récupérée. Sans clé, la caisse est fermée : aucun ticket ne se vend sans signature.

| Situation | Que faire |
| --- | --- |
| La caisse affiche « Caisse bloquée : clé de signature indisponible » (navigateur vidé, profil réinitialisé) | Un gérant ouvre « Conformité » (bouton « Ouvrir Conformité »), « Créer une nouvelle clé de signature », confirme « Créer la clé ». La nouvelle clé est enregistrée au prochain ticket ; les tickets déjà signés restent valables avec l'ancienne clé. N'importe quel gérant peut le faire, avec une seule confirmation, inscrite au journal technique. |
| Poste volé, cassé ou remplacé | Restaurer le nouveau poste (paragraphe 6.2) en indiquant la caisse remplacée, puis révoquer l'ancienne (paragraphe 10). |
| Un employé a quitté le magasin avec un code PIN connu | Changer le code dans Réglages, rubrique « Utilisateurs », « Changer le code ». |

Après chacun de ces cas : lancer « Audit de la chaîne » et noter l'événement dans le suivi.

## 9. Jeu d'essai

Réservé au gérant. Le panneau « Jeu d'essai » se trouve dans « Réglages » ; il n'apparaît pas pour un caissier.

- **À quoi il sert.** Remplit un magasin **vide** avec des données réalistes pour s'entraîner, faire une démonstration ou
  former les équipes avant l'ouverture : produits, réceptions avec lots et dates limites, remplissages de bacs, prix,
  28 jours de ventes et leurs clôtures. Le panneau propose deux types de magasin, choisis dans le sélecteur « Type de
  magasin » : « Épicerie de vrac » (300 produits) ou « Primeur » (120 produits).
- **Comment.** Bouton « Charger un jeu d'essai », puis confirmation par la fenêtre « Charger le jeu d'essai « Épicerie
  de vrac » ? » (ou « Primeur ») avec le bouton « Charger le jeu d'essai ». La fenêtre précise que le magasin sera marqué
  « magasin d'essai » et que l'opération ne peut pas être annulée.
- **Pendant le chargement.** Une fenêtre « Chargement du jeu d’essai » bloque l’application jusqu’à la fin : pas de
  navigation, pas de vente, pas de scan. La fenêtre n’a **aucun bouton** : elle affiche une barre de progression et
  « Chargement en cours : préparation du magasin… » tant que le total n’est pas connu, puis
  « Chargement en cours : X sur Y. Ne fermez pas l’application. ». L’application ignore les clics et les touches
  jusqu’à la fin du chargement (R2-F1). Ne pas forcer la fermeture : attendre la fin.
- **Fin du chargement.** Une bannière verte affiche « Jeu d'essai chargé : N tickets, N livraisons, N clôtures ».
  Le panneau affiche aussi le tableau **« Comptes d'essai créés »** (colonnes Nom, Rôle, PIN) : voir ci-dessous.
  Le tableau reste affiché jusqu'à la sortie de « Réglages » ; il ne réapparaît pas ensuite, d'où ce paragraphe.
- **Échec.** Une bannière rouge affiche « Le jeu d'essai n'a pas pu être chargé : <raison> ». Signaler le problème
  (paragraphe 13) avant toute nouvelle tentative.
- **Quand.** Seulement avant la première vraie vente, sur un magasin sans aucune donnée métier. Le serveur et les
  caisses d'essai ne doivent pas être ceux du magasin réel, sauf décision de l'accompagnant.
- **Magasin non vide.** Le bouton n'est pas proposé ; le panneau affiche « Le magasin contient déjà des données : un
  jeu d'essai ne peut pas être chargé. » La même règle est appliquée côté chargement.
- **Ce qui est irréversible.** Les écritures du jeu d'essai entrent dans la chaîne signée comme les autres et **ne
  peuvent pas être défaites** : il n'existe aucune suppression dans Kilo. Un magasin chargé avec un jeu d'essai
  reste un « magasin d'essai » : le bandeau « Magasin d'essai » s'affiche dans l'en-tête de tous les écrans, et le
  panneau rappelle « Ce magasin est un magasin d'essai : ses données servent à essayer Kilo. » Pour repartir d'un
  magasin réel, il faut une installation neuve (nouvelle base) : ne jamais charger le jeu d'essai sur le magasin du
  pilote réel.

### Comptes d'essai

Chaque jeu d'essai crée les mêmes trois comptes (fichiers `analytics/fixtures/pilot_bulk.json` et
`analytics/fixtures/pilot_greengrocer.json`, clé `users`) :

| Nom | Rôle | PIN de démonstration |
| --- | --- | --- |
| Alex Gérant | Gérant | 482913 |
| Sam Caisse | Caissier | 275846 |
| Lou Caisse | Caissier | 630519 |

- **Décision provisoire (M5-8).** Les PIN de démonstration sont **publics** : ils figurent dans le dépôt du code et
  dans ce runbook. Ils ne doivent servir que sur un magasin d'essai. **Changer les PIN avant tout usage réel** : dans
  « Réglages », « Utilisateurs », action « Changer le code » pour chacun des trois comptes, ou ne jamais utiliser le
  magasin d'essai pour une vente réelle. Le formateur doit savoir que ces comptes existent après un chargement.
- **Décision provisoire (M5-4).** Un jeu d'essai dans une vraie chaîne n'est autorisé que sur un magasin vide ; il est
  inscrit au journal technique.

## 10. Révoquer un appareil

À faire quand une caisse est perdue, volée ou remplacée. Un appareil révoqué est refusé par le serveur (réponse 401) :
il ne peut plus envoyer ni lire d'événements. Ses données déjà sur le serveur restent (rien n'est supprimé).

```bash
curl -X POST http://<serveur>:3000/admin/devices/<identifiant de la caisse>/revoke \
  -H "Authorization: Bearer <jeton administrateur>" -H "content-type: application/json" \
  -d '{"storeId":"store-1"}'
# {"revoked":1}
```

L'identifiant de l'appareil figure dans Réglages, rubrique « Synchronisation » (« Identifiant de l'appareil »).
Réponse `{"revoked":1}` : jeton révoqué. Réponse 404 `unknown_device` : aucun jeton actif pour cet identifiant (déjà
révoqué ou identifiant faux). Les jetons définis dans l'environnement (`KILO_DEVICE_TOKENS`) sont de la
configuration : ils ne se révoquent pas par cette route.

Pour réassocier un appareil légitime : émettre un nouveau code (paragraphe 14 de install.md).

## 11. Limites connues

- Paquet serveur fourni avec chaque version (`kilo-server-<version>`, install.md paragraphe 2 bis) ; la construction
  depuis le dépôt reste possible (install.md paragraphe 3).
- Sauvegarde : sans chiffrement, copie hors site et rétention gérées par Kilo (M5-3).
- Poste restauré = nouvelle caisse (M5-1). Chaîne d'une caisse perdue : fin à la copie du serveur.
- Pas de mode formation (F14) : toute vente enregistrée est une vraie vente de la chaîne signée.
- Pas de suppression, jamais, dans l'application : les corrections sont des écritures supplémentaires.
- Durée de conservation du registre de traçabilité et des archives non fixée (M5-5) : tout est conservé.
- Pas d'export du journal technique en fichier : il se consulte et se filtre à l'écran (voir paragraphe 13).
- Un grand total par caisse peut passer sous zéro après le remboursement d'une vente d'une autre caisse (F10).
- Pas de terminal de paiement intégré : le vendeur saisit le montant.
- Audit mensuel de 6 000 tickets : environ 3,3 s seul, plus lent quand la machine est chargée (R3).
- Caisses et serveur échangent en HTTP clair sur le réseau du magasin : **Décision provisoire (M6-6)**, réseau de
  confiance uniquement. Hôtes acceptés en `http://` : adresse privée (`10.x.x.x`, `172.16.x.x` à `172.31.x.x`,
  `192.168.x.x`), lien local (`169.254.x.x`), IPv6 ULA (`fc00::/7`) et lien local (`fe80::/10`), nom en `.local`, nom
  court sans point (résolu par le DNS du poste, peut désigner une autre machine), `localhost`, `127.x.x.x` et `::1`.
  `http://` vers toute autre adresse, publique ou `100.64.x.x`, est refusé partout, installateur compris. HTTPS par
  reverse proxy recommandé (install.md paragraphe 11).

Liste complète des points ouverts : [../plans/post-mvp-checklist.md](../plans/post-mvp-checklist.md).

## 12. Fiche de suivi quotidien du pilote

À remplir chaque soir par le gérant ou l'accompagnant, une ligne par jour. Seuils tirés des objectifs
(`docs/specs/mvp-spec.md`, « Contexte et objectifs » et « Critères d'acceptation transverses »).

| Date | Caisses actives | Temps d'attente en caisse (min, file aux heures de pointe) | Ticket validé en moins de 3 s après le dernier scan (oui / non) | Réception : lignes saisies / durée (min) | Lignes rapprochées automatiquement (% , cible 80 % après 4 semaines) | Erreurs d'étiquette (nombre, détail) | Prix avec marge réelle < marge cible (nombre, cible 0) | Écarts de stock (produit, écart constaté) | Écart de caisse au Z (EUR) | Z fait (oui / non) | Panne ou incident (heure, durée) | Sync en attente en fin de journée (nombre) | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |

Repères de lecture :

| Mesure | Objectif de la spécification |
| --- | --- |
| Temps d'attente en caisse | Ticket validé en moins de 3 s après le dernier scan, ligne ajoutée en moins de 300 ms (observer et noter les cas lents) |
| Temps de réception | 20 lignes en moins de 5 minutes |
| Rapprochement automatique | 80 % des lignes de réception après quatre semaines |
| Erreurs d'étiquette | Aucune étiquette fausse (prix, DLC, poids) ; noter chaque cas |
| Marge | Marge réelle supérieure ou égale à la marge cible après arrondi, dans 100 % des cas |
| Écarts de stock | Comparer le stock affiché au comptage physique d'un échantillon (par exemple 10 produits) chaque semaine |
| Top 12 | Les 12 produits les plus vendus de la semaine sont accessibles en un tap ; aucun produit en rupture mis en avant |
| Coupure réseau | Aucune vente perdue après une coupure |

Bilan hebdomadaire : faire l'audit de la chaîne (paragraphe 3), vérifier la dernière sauvegarde et sa copie hors
site, relire cette fiche avec le gérant.

## 13. Signaler un problème

Envoyer à l'équipe de développement, par le canal convenu pour le pilote :

1. **Ce qui s'est passé** : l'écran, l'action, l'heure, la caisse, ce qui était attendu et ce qui est arrivé.
2. **La version de Kilo** : le numéro imprimé sur le ticket (version du logiciel) ou, côté serveur,
   `curl http://<serveur>:3000/setup/status` (champ `version`). Ajouter le système et le navigateur ou l'application
   utilisés.
3. **Des captures d'écran** du message d'erreur complet.
4. **Le journal technique** : écran « Conformité », section « Journal des événements techniques » ; filtrer par
   « Type d'événement » (par exemple « Erreur », « Audit », « Version du logiciel ») et par dates (« Du », « Au »),
   puis capturer la liste. Il n'existe pas d'export en fichier dans cette version.
5. **Le résultat de l'audit** : « Audit de la chaîne », « Lancer l'audit », avec le « Détail technique » des lignes en
   erreur ; côté serveur, la réponse de `/admin/stores/<magasin>/audit` (paragraphe 5).
6. **La console du serveur** : les dernières lignes affichées, sans le jeton administrateur ni les mots de passe.
7. Pour un problème de restauration : le code de sortie de la commande et son message.

Ne jamais envoyer : le jeton administrateur, `kilo-server.json`, les codes PIN, un fichier de sauvegarde. Ne rien
supprimer pour « réparer » : Kilo n'a pas de suppression, les corrections se font par de nouvelles écritures.

## 14. Récapitulatif des décisions provisoires touchant le pilote

| Réf. | Sujet | Comportement en vigueur |
| --- | --- | --- |
| F1 | Clôtures | Un Z par jour avec des ventes ; mois clos une fois terminé ; Z tardif refusé après clôture du mois |
| F4 | Remplacement de clé | Tout gérant, une confirmation, inscrit au journal |
| F6 | Archives | Une par caisse et par mois, clé du serveur non chiffrée, rien n'est supprimé |
| F11 | Étiquette au poids périmée | Prix actuel facturé, avec avertissement |
| F12 | Fiche du magasin | Seul le nom bloque les ventes ; SIRET, adresse et TVA sont conseillés |
| M5-1 | Poste restauré | Nouvelle caisse, ancienne marquée remplacée |
| M5-2 | Installation du serveur | Code d'installation dans la console, secrets montrés une fois, configuration non chiffrée |
| M5-3 | Sauvegardes | Fichier en clair, chiffrement, copie hors site et conservation à la charge de l'exploitant |
| M5-4 | Jeu d'essai | Seulement sur un magasin vide, journalisé, magasin marqué « d'essai » |
| M5-8 | Comptes d'essai | PIN de démonstration publics (dépôt et runbook), à changer avant tout usage réel |
| M6-6 | HTTP sur le réseau du magasin | HTTP clair accepté vers adresses privées (10.x, 172.16.x à 172.31.x, 192.168.x), lien local (169.254.x, fe80::/10), IPv6 ULA (fc00::/7), noms en `.local`, noms courts sans point et localhost ; HTTP vers une adresse publique refusé partout, installateur compris ; réseau de confiance uniquement, HTTPS par reverse proxy recommandé |
