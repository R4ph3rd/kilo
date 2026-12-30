# M10 Scan fournisseur mobile et reprise GeskoPro : dossier de validation

- Branche : `claude/laughing-maxwell-ba0ilt`, version vérifiée `8e49f57`, `main` 0.1.2 comprise. Rien n'est sur `main`.
- Plan : `docs/plans/m10-mobile-scan-import.md`. Revues : `m10-mobile-scan-import-round-1.md` (corrections demandées), `round-2.md` et `round-3.md`. Tests : `m10-mobile-scan-import-test.md`.

## Ce qui change

### Réception par scan (téléphone et poste)

- La caméra lit en continu les codes-barres et QR codes des colis, sans réseau. La douchette et la saisie marchent toujours.
- Code connu et complet : la ligne s'ajoute seule. Même code relu : un colis de plus. « Valider la réception » met à jour le stock, les lots et le prix d'achat. Le prix de vente est seulement proposé.
- Code inconnu : créer la fiche (nom, TVA et allergènes confirmés par une personne) ou le rattacher à un produit existant. Il est reconnu à la réception suivante.
- Annuler le dernier colis, supprimer une ligne, corriger un code rattaché au mauvais produit.
- Deux appareils sur la même réception : Kilo signale les écarts, dit quoi faire, et ne corrige jamais le stock seul.

### Reprise GeskoPro (Gestion, « Import »)

- Fichiers CSV : articles, fournisseurs, stock de départ, historique des ventes. Une simulation précède chaque écriture. Relancer le même import n'ajoute rien.
- Un produit emballé sans lot ni date attend dans une liste « à compléter ».
- L'historique des ventes alimente les statistiques et la grille de vente. Il n'entre ni dans les tickets, ni dans le Z, ni dans les clôtures. Aucun client n'est importé.

### Aussi

- « Mise à jour nécessaire » sur un appareil trop ancien pour lire certaines données ; il les récupère après sa mise à jour.
- Défauts plus anciens corrigés : deux appuis sur « Enregistrer une perte » retiraient le stock deux fois, « Verser » remplissait le bac deux fois, un écran pouvait rester vide après une lecture ratée.

## Vérifié

| Quoi | Résultat |
| --- | --- |
| Tests automatiques sur `8e49f57` | environ 4 300, aucun échec, 1 ignoré |
| Tests de bout en bout | 79 sur 79, dont une caméra simulée au format téléphone, hors ligne |
| Contrôle fiscal d'un mois simulé | 2,3 s (5 s permises) |
| CI GitHub | verte sur `8e49f57`, tests de bout en bout compris ; les applications Android, iOS et Windows ne sont pas construites sur cette branche |
| Règles 1 à 10 de `CLAUDE.md` | tenues, preuves dans la revue du tour 2 |

## Jamais vérifié

- Un vrai téléphone, de vrais colis, une vraie douchette.
- Un vrai fichier GeskoPro : tout a été testé sur des fichiers fabriqués.
- La caméra dans les applications Android, iOS et Windows installées.
- Un échec isolé d'un test de l'écran Prix (1 fois, non reproduit) : un défaut qui donne le même symptôme a été corrigé, mais le lien n'est pas prouvé.

## Mise en service, dans cet ordre

1. Mettre à jour le serveur, puis tous les appareils.
2. Importer le catalogue et le stock depuis un seul poste de bureau, pas une caisse, en gardant le nom de source proposé.
3. Compléter les lots, dates et allergènes manquants.
4. Importer l'historique des ventes.
5. Conserver les archives fiscales de GeskoPro.

En attendant mieux, valider chaque réception depuis un seul appareil.

## À essayer

1. Réception, « Scanner avec la caméra » : un produit connu, le même une deuxième fois, un colis inconnu, une étiquette froissée ou brillante.
2. Gestion, « Import » : tes fichiers GeskoPro, sur un magasin d'essai, jusqu'à la simulation. Comparer les totaux avec GeskoPro avant d'importer.
3. Clôture Z avant et après l'import des ventes : les chiffres ne changent pas.

## Décisions qui te reviennent

1. Mettre sur `main`, ou attendre l'essai sur téléphone et le fichier réel.
2. Étiquette d'un produit importé sans allergènes : imprimée avec « non renseigné » (en place) ou bloquée (M10-7, légal).
3. Avec ton conseil fiscal : historique séparé (M10-1), stock de départ (M10-2, M10-8), import depuis une caisse (M10-10), surplus compté en perte (M10-18), « C'est réglé » dans le journal signé (M10-19).
4. Textes à relire, écrits sans toi : phrases « Décision provisoire », avertissements entre appareils, import. Ils sont dans `apps/desktop/src/i18n/fr.ts` (`issues.*`, `import.*`, `provisional.*`).
5. iPhone : un compte Apple Developer est nécessaire pour installer l'app (M10-4).

## Points mineurs laissés ouverts

Liste complète : `docs/plans/post-mvp-checklist.md`, M10-1 à M10-26. Les plus utiles à connaître :

- Fichiers Excel non lus : enregistrer en CSV.
- Deux écarts de stock rares entre appareils peuvent ne pas être signalés (M10-22, M10-23).
- Changer de source entre deux imports double le stock en attente (M10-15).
- Si un autre appareil valide la réception pendant une saisie : une ligne cachée derrière la recherche de produit est perdue sans message, des codes de colis retirés peuvent être proposés en trop, et quitter l'écran Réception efface les codes gardés (M10-25). À corriger en premier dans la suite.
