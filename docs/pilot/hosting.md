# Héberger Kilo sur internet

Hébergement mutualisé Hostinger + Neon : voir [hosting-hostinger-neon.md](hosting-hostinger-neon.md).

**Décision provisoire (M9-7, M9-8).** Les images utilisées (`node:22-slim`, `postgres:16-alpine`, `caddy:2-alpine`) et les
réglages de sécurité (limites de débit, origines autorisées) sont des valeurs de départ, en attente de validation
(`docs/plans/post-mvp-checklist.md`). Le dépôt fournit ce kit ; rien n'est déployé à votre place.

## 1. À quoi il sert

Le serveur Kilo installé dans le magasin ne répond que sur le réseau du magasin. Pour que les clients consultent la
boutique et commandent depuis chez eux, il faut un serveur accessible depuis internet, en https. Le kit du dossier
`deploy/` lance trois conteneurs sur une machine louée (VPS Linux) :

| Conteneur | Rôle |
| --- | --- |
| `server` | Serveur Kilo : synchronisation des caisses, API des commandes, boutique à `/boutique/` |
| `postgres` | PostgreSQL 16, avec les comptes `kilo_owner` (migrations, sauvegarde) et `kilo_app` (ajout et lecture) |
| `proxy` | Caddy : https automatique, seul accessible depuis internet (ports 80 et 443) |

Les ventes en caisse ne dépendent pas de ce serveur : sans connexion, la caisse continue à vendre et synchronise plus
tard. Seules les commandes en ligne ont besoin du réseau.

## 2. Prérequis, domaine et DNS

- Une machine Linux avec une adresse publique, Docker Engine et le greffon `docker compose` ; 2 Go de mémoire
  suffisent pour l'exécution, la construction de l'image en demande davantage.
- Un nom de domaine (ou sous-domaine), par exemple `boutique.exemple.fr`. Chez le fournisseur du domaine, créer un
  enregistrement `A` vers l'adresse IPv4 de la machine (et `AAAA` vers l'adresse IPv6 si elle en a une).
- Pare-feu : ouvrir les ports 80 et 443 (TCP, et 443 en UDP pour HTTP/3). Ne pas ouvrir 3000 ni 5432 : le kit ne les
  publie pas.

## 3. Démarrer

```bash
git clone https://github.com/R4ph3rd/kilo.git && cd kilo
git checkout v0.1.2                       # la version publiée
cp deploy/.env.example deploy/.env
chmod 600 deploy/.env
# Remplir deploy/.env : KILO_DOMAIN, puis quatre secrets différents, chacun avec « openssl rand -hex 24 »
docker compose -f deploy/compose.yaml up -d --build
docker compose -f deploy/compose.yaml ps  # les trois services « running », server et postgres « healthy »
```

Les mots de passe et le jeton ne contiennent que des lettres et des chiffres. Les comptes PostgreSQL sont créés au
premier démarrage seulement : changer ensuite un mot de passe dans `.env` ne le change pas dans la base (utiliser
`ALTER ROLE ... PASSWORD` dans `postgres`, puis relancer).

**Si vous choisissez vos propres mots de passe** pour `KILO_OWNER_PASSWORD` et `KILO_APP_PASSWORD` : le kit les place
dans les adresses `KILO_DATABASE_URL` et `KILO_MIGRATION_DATABASE_URL`, où les caractères spéciaux
(`@ : / ? # % &` et les espaces) sont mal lus ou réencodés sans avertissement. Choisissez-les sans ces caractères : un
encodage en pourcentage (`@` devient `%40`) ne convient pas ici, car la même valeur sert à créer le compte PostgreSQL.

La base est configurée par les variables d'environnement : l'installateur guidé de l'application n'est pas utilisé ici.

**Https.** Caddy demande et renouvelle seul un certificat Let's Encrypt pour `KILO_DOMAIN` dès que le DNS pointe vers la
machine et que les ports 80 et 443 sont ouverts. En cas d'échec : `docker compose -f deploy/compose.yaml logs proxy`.
Pour un essai sur votre ordinateur, `KILO_DOMAIN=localhost` produit un certificat local que le navigateur signale.

La boutique est à `https://<domaine>/boutique/` (l'adresse racine y redirige).

Design system : `https://<domaine>/storybook/` (catalogue des composants de l'interface, à partir de la version 0.1.2).
**Décision provisoire** : cette page est **publique** (lecture seule, aucune donnée du magasin). Pour la masquer,
ajouter `KILO_STORYBOOK=0` dans `deploy/.env`, puis lancer `docker compose -f deploy/compose.yaml up -d server` :
l'adresse répond « 404 ».

**Associer une caisse** (code à usage unique, `store-1` étant l'identifiant du magasin) :

```bash
docker compose -f deploy/compose.yaml exec server node dist/pair.js --store store-1
```

Une caisse **déjà associée** affiche son identifiant de magasin dans **Réglages → Synchronisation** (champ
« Identifiant du magasin ») : utiliser cette valeur à la place de `store-1`, dans la commande ci-dessus et dans
`KILO_STOREFRONT_STORE_ID` (`deploy/.env`). `store-1` convient à une première installation seulement.

Dans l'application, saisir l'adresse `https://<domaine>` et le code. Un magasin qui a déjà un serveur local ne doit pas
repartir d'une base vide : sauvegarder l'ancien serveur et restaurer ici (paragraphe 4) avant de rediriger les caisses.

## 4. Sauvegardes

C'est la commande de sauvegarde habituelle du serveur (voir `runbook.md`, paragraphe 5), lancée dans le conteneur. Le
fichier va dans le volume `backups`, puis il faut le copier hors de la machine :

```bash
NOM=kilo-$(date +%F).jsonl
docker compose -f deploy/compose.yaml exec server node dist/backup.js /backups/$NOM
docker compose -f deploy/compose.yaml cp server:/backups/$NOM ./$NOM
```

- Une sauvegarde par jour et avant chaque mise à jour. Un nom existant n'est jamais écrasé.
- Le fichier est **en clair** et contient la clé de signature des archives : le chiffrer et le protéger comme la base.
- L'automatisation (tâche planifiée) et la copie hors site sont à votre charge.
- Vérifiez que la sauvegarde contient ce que vous attendez, y compris les données des clients (nom, téléphone, e-mail),
  qui sont conservées dans la base et soumises à vos obligations RGPD.

**Restaurer** (base vide uniquement, donc avant le premier démarrage du serveur sur une nouvelle machine) :

```bash
docker compose -f deploy/compose.yaml up -d postgres
docker compose -f deploy/compose.yaml run --rm -v "$PWD/kilo-AAAA-MM-JJ.jsonl:/restore.jsonl:ro" \
  server node dist/restore.js /restore.jsonl
docker compose -f deploy/compose.yaml up -d
```

Le fichier doit être lisible par l'utilisateur du conteneur (`chmod 644` le temps de la restauration, puis le retirer).
La restauration refuse une base qui contient déjà des données de Kilo.

Ne lancez **jamais** `docker compose down -v` : l'option `-v` supprime la base, les sauvegardes et les certificats.

## 5. Mettre à jour

```bash
# 1. sauvegarder (paragraphe 4)
git fetch --tags && git checkout vX.Y.Z
docker compose -f deploy/compose.yaml up -d --build
docker compose -f deploy/compose.yaml logs server | tail -n 20
```

Les migrations s'appliquent au démarrage et ne font qu'ajouter ; revenir à une version antérieure après une migration
n'est pas prévu (restaurer alors la sauvegarde sur une base vide). Mettre aussi à jour les images de base de temps en
temps : `docker compose -f deploy/compose.yaml pull postgres proxy` et `build --pull server`. Rester sur PostgreSQL 16 :
un changement de version majeure demande une sauvegarde puis une restauration.

## 6. Sécurité

- Seul Caddy est exposé. `/admin/*` et `/setup/*` sont refusés depuis internet (404) : les commandes d'administration
  s'exécutent dans le conteneur. L'audit se lance avec
  `docker compose -f deploy/compose.yaml exec server node -e "fetch('http://127.0.0.1:3000/admin/stores/store-1/audit',{headers:{authorization:'Bearer '+process.env.KILO_ADMIN_TOKEN}}).then(r=>r.text()).then(console.log)"`.
- **Limites de débit** (provisoires, M9-8), par adresse de client : commandes 10 par 10 min, créations de compte 5 par
  heure, connexions et changements de mot de passe 20 par 15 min (compteur commun), lectures, annulations et
  effacements d'une commande 120 par min. Cinq mots de passe faux bloquent le compte 15 min (connexion ou changement,
  comptés à part). Ces compteurs sont en mémoire : un redémarrage les remet à zéro.
- **Adresse réelle du client** : `KILO_TRUST_PROXY=1` (réglé dans `compose.yaml`, un seul proxy de confiance) permet
  au serveur de la voir derrière Caddy ; sans ce réglage tous les clients partagent les mêmes limites. Ne pas publier
  le port 3000 : un client pourrait alors falsifier cette adresse.
- **Origines autorisées** : par défaut, seules les pages du même domaine lisent l'API publique. Si la boutique est
  hébergée ailleurs, renseigner `KILO_STOREFRONT_ORIGINS=https://www.exemple.fr` (plusieurs séparées par des virgules,
  jamais `*`).
- **Liens de suivi de commande** : chaque client reçoit un lien signé. Sans réglage, la clé de signature des liens est
  dérivée de la clé du serveur (conservée dans la base, donc dans les sauvegardes) : rien à faire. Pour une clé à part,
  ajouter `KILO_ORDER_TOKEN_SECRET` (32 caractères au moins, `openssl rand -hex 32`) dans `deploy/.env`, à conserver
  avec les autres secrets : il n'est pas dans les sauvegardes de la base.
  **Changer de clé** (fuite d'un lien ou du secret) : modifier la valeur, puis
  `docker compose -f deploy/compose.yaml up -d server`. Tous les liens déjà envoyés cessent de fonctionner, y compris
  ceux qui permettent à un client sans compte d'annuler ou d'effacer sa commande (le faire alors à la main sur
  demande) ; les commandes ne sont pas touchées et les clients avec compte retrouvent les leurs en se reconnectant.
  Définir ce secret pour la première fois a le même effet. Le retirer revient à la clé dérivée : les liens signés
  avec le secret cessent alors de fonctionner.
- `deploy/.env` reste sur la machine (droits `0600`) et n'est jamais versionné.
- Tenir la machine à jour (correctifs du système et de Docker), connexion SSH par clé.
- Paiement au retrait en magasin uniquement : aucune donnée bancaire ne passe par ce serveur.
- **Conservation des données des clients** (provisoire, M9-6) : au démarrage puis chaque jour, le serveur efface le
  nom, le téléphone, l'e-mail et le mot de passe des comptes sans commande depuis 24 mois, et les coordonnées des
  commandes sans compte de plus de 24 mois. Les commandes restent, anonymes. Pour une autre durée, ajouter
  `KILO_PII_RETENTION_MONTHS=36` (entier de 1 à 600) dans `deploy/.env`. Un effacement est définitif. Après la
  restauration d'une ancienne sauvegarde, la purge du démarrage efface de nouveau ce qui a dépassé la durée ; les
  effacements demandés par des clients sont à refaire à la main.
