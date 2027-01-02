# Écrans de la boutique (`apps/store`)

Inventaire des écrans et des états, dans l'ordre du parcours client. Il reprend
`apps/store/figma/scenarios.mjs`, qui fait foi (test de couverture :
`node --test apps/store/figma/coverage.test.mjs`).

Formats : **Mobile** 390×844 et **Desktop** 1440×900, chaque état dans les deux. Thème : clair
seulement, la boutique n'a pas de thème sombre.

Tableaux réécrits par `node apps/store/figma/inventory.mjs`. Colonne « Suite » : les écrans
suivants, puis les retours (Retour, Fermer, Annuler), puis l’écran dont la ligne est un état.

## Données

- « démo » : catalogue intégré `?demo=1` (`src/lib/demo.ts`), commande en ligne fermée ; utilisé
  pour le catalogue, comme `e2e/store.spec.ts`.
- « serveur » : un serveur Kilo réel alimenté par `e2e/seed.ts`, commande en ligne ouverte, comme
  `e2e/ordering.spec.ts`. Horloge figée au 15/06/2026 09:30 (Europe/Paris).
- Les réponses des comptes et des commandes (`/me`, `/orders`, `/customers`, `/sessions`) sont
  des réponses fictives fixées par `figma/drive.mjs`, conformes à `packages/core/src/orders/api.ts`.
- Les échecs hors ligne sont des requêtes coupées : la boutique n'a pas de mode hors ligne propre.

## Parcours et écrans

## 30 Boutique — Arrivée

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 30.01 | Ouverture — chargement | `store.load.loading` | App.tsx | `store.home.default` |
| 30.02 | Ouverture — magasin injoignable (hors ligne) | `store.load.network` | App.tsx | `store.home.default` ; état de 30.01 |
| 30.03 | Ouverture — erreur du serveur | `store.load.server` | App.tsx | état de 30.01 |
| 30.04 | Ouverture — fichier de configuration absent | `store.load.config` | App.tsx | état de 30.01 |
| 30.05 | Ouverture — boutique non configurée | `store.load.notConfigured` | App.tsx | état de 30.01 |

## 31 Boutique — Accueil

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 31.01 | Accueil — catalogue | `store.home.default` | screens/Home.tsx, components/StoreProductCard.tsx, components/OfferCards.tsx | `store.category.fruits`, `store.home.notice`, `store.offer.basket` |
| 31.02 | Accueil — commande en ligne ouverte | `store.home.orderingOpen` | screens/Home.tsx, components/StoreProductCard.tsx, components/OfferCards.tsx | `store.product.shop` |
| 31.03 | Accueil — catalogue vide | `store.home.emptyCatalogue` | screens/Home.tsx | état de 31.01 |
| 31.04 | Accueil — compte pas encore ouvert (dialogue) | `store.home.notice` | components/NoticeDialog.tsx | retour : `store.home.default` |

## 32 Boutique — Rayons et recherche

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 32.01 | Rayon — tous les produits | `store.category.all` | screens/Category.tsx, components/StoreProductCard.tsx | `store.category.fruits`, `store.search.prompt` |
| 32.02 | Rayon — un rayon (promotions, bientôt épuisé) | `store.category.fruits` | screens/Category.tsx, components/StoreProductCard.tsx | `store.product.weighed`, `store.category.added` |
| 32.03 | Rayon — produit ajouté depuis la carte | `store.category.added` | screens/Category.tsx, components/StoreProductCard.tsx |  |
| 32.04 | Rayon — avec un produit épuisé | `store.category.outOfStock` | screens/Category.tsx, components/StoreProductCard.tsx | état de 32.02 |
| 32.05 | Rayon — rayon vide | `store.category.empty` | screens/Category.tsx | état de 32.02 |
| 32.06 | Rayon — rayon inconnu | `store.category.notFound` | screens/Category.tsx | `store.category.all` ; état de 32.02 |
| 32.07 | Recherche — champ vide | `store.search.prompt` | screens/Search.tsx | `store.search.results` |
| 32.08 | Recherche — résultats | `store.search.results` | screens/Search.tsx, components/StoreProductCard.tsx |  |
| 32.09 | Recherche — aucun résultat | `store.search.none` | screens/Search.tsx | `store.category.all` ; état de 32.08 |

## 33 Boutique — Produit et offres

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 33.01 | Produit — au poids, en stock | `store.product.weighed` | screens/Product.tsx | `store.product.weighedAdded` ; retour : `store.category.fruits` |
| 33.02 | Produit — ajouté au panier | `store.product.weighedAdded` | screens/Product.tsx | `store.cart.drawer` |
| 33.03 | Produit — déjà au panier (mettre à jour) | `store.product.alreadyInCart` | screens/Product.tsx | état de 33.01 |
| 33.04 | Produit — à la pièce | `store.product.piece` | screens/Product.tsx | état de 33.01 |
| 33.05 | Produit — en promotion, bientôt épuisé | `store.product.promoLow` | screens/Product.tsx | état de 33.01 |
| 33.06 | Produit — épuisé | `store.product.out` | screens/Product.tsx | état de 33.01 |
| 33.07 | Produit — commande en ligne ouverte | `store.product.shop` | screens/Product.tsx | `store.cart.shop` |
| 33.08 | Produit — retiré de la vente | `store.product.notFound` | screens/Product.tsx | état de 33.01 |
| 33.09 | Offre — panier composé | `store.offer.basket` | screens/Offer.tsx | `store.offer.basketAdded` |
| 33.10 | Offre — panier ajouté | `store.offer.basketAdded` | screens/Offer.tsx |  |
| 33.11 | Offre — panier indisponible | `store.offer.basketSoldOut` | screens/Offer.tsx | état de 33.09 |
| 33.12 | Offre — remise en pourcentage | `store.offer.percent` | screens/Offer.tsx, components/StoreProductCard.tsx | état de 33.09 |
| 33.13 | Offre — offre terminée | `store.offer.notFound` | screens/Offer.tsx | `store.home.default` ; état de 33.09 |

## 34 Boutique — Panier

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 34.01 | Volet panier — vide | `store.cart.drawerEmpty` | components/CartView.tsx | `store.category.all` ; retour : `store.home.default` |
| 34.02 | Volet panier — rempli (poids, pièces, panier composé) | `store.cart.drawer` | components/CartView.tsx | `store.cart.page` ; retour : `store.product.weighedAdded` |
| 34.03 | Panier — rempli | `store.cart.page` | screens/CartPage.tsx, components/CartView.tsx | `store.cart.notice` |
| 34.04 | Panier — vide | `store.cart.empty` | screens/CartPage.tsx, components/CartView.tsx | `store.category.all` ; état de 34.03 |
| 34.05 | Panier — articles épuisés ou retirés | `store.cart.unavailable` | screens/CartPage.tsx, components/CartView.tsx | état de 34.03 |
| 34.06 | Panier — commande en ligne pas encore ouverte (dialogue) | `store.cart.notice` | screens/CartPage.tsx, components/NoticeDialog.tsx | retour : `store.cart.page` |
| 34.07 | Panier — commande ouverte, panier composé à prendre en magasin | `store.cart.shop` | screens/CartPage.tsx, components/CartView.tsx | `store.checkout.account` |

## 35 Boutique — Commande

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 35.01 | Commande — choix du compte | `store.checkout.account` | screens/Checkout.tsx, components/AccountForm.tsx | `store.checkout.guest`, `store.checkout.signUp` ; retour : `store.cart.shop` |
| 35.02 | Commande — création de compte | `store.checkout.signUp` | screens/Checkout.tsx, components/AccountForm.tsx |  |
| 35.03 | Commande — invité, formulaire vide | `store.checkout.guest` | screens/Checkout.tsx | `store.checkout.filled` |
| 35.04 | Commande — erreurs de saisie et créneau manquant | `store.checkout.errors` | screens/Checkout.tsx | état de 35.03 |
| 35.05 | Commande — créneau choisi, consentement donné | `store.checkout.filled` | screens/Checkout.tsx | `store.checkout.sent` |
| 35.06 | Commande — envoi en cours | `store.checkout.sending` | screens/Checkout.tsx | état de 35.05 |
| 35.07 | Commande — créneau complet | `store.checkout.slotTaken` | screens/Checkout.tsx | état de 35.05 |
| 35.08 | Commande — produit épuisé entre-temps | `store.checkout.outOfStock` | screens/Checkout.tsx | état de 35.05 |
| 35.09 | Commande — hors ligne à l’envoi | `store.checkout.offline` | screens/Checkout.tsx | état de 35.05 |
| 35.10 | Commande — trop de tentatives | `store.checkout.rateLimit` | screens/Checkout.tsx | état de 35.05 |
| 35.11 | Commande — client connecté | `store.checkout.signedIn` | screens/Checkout.tsx | état de 35.01 |
| 35.12 | Commande — compte en cours de chargement | `store.checkout.accountLoading` | screens/Checkout.tsx | état de 35.01 |
| 35.13 | Commande — session expirée | `store.checkout.expired` | screens/Checkout.tsx, components/AccountForm.tsx | état de 35.01 |
| 35.14 | Commande — aucun créneau disponible | `store.checkout.noSlot` | screens/Checkout.tsx, components/AccountForm.tsx | état de 35.01 |
| 35.15 | Commande — rien à commander (panier composé seul) | `store.checkout.basketsOnly` | screens/Checkout.tsx, components/CartView.tsx | état de 35.01 |
| 35.16 | Commande — panier vide | `store.checkout.empty` | screens/Checkout.tsx | état de 35.01 |
| 35.17 | Commande — panier vide, dernière commande | `store.checkout.emptyLastOrder` | screens/Checkout.tsx | `store.order.placed` ; état de 35.01 |
| 35.18 | Commande — commande en ligne fermée | `store.checkout.closed` | screens/Checkout.tsx | état de 35.01 |

## 36 Boutique — Suivi de commande

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 36.01 | Confirmation — commande envoyée | `store.checkout.sent` | screens/Order.tsx | `store.order.cancelConfirm`, `store.order.placed` |
| 36.02 | Suivi — reçue | `store.order.placed` | screens/Order.tsx | `store.order.cancelConfirm`, `store.order.accepted` |
| 36.03 | Suivi — chargement | `store.order.loading` | screens/Order.tsx | état de 36.02 |
| 36.04 | Suivi — acceptée (en préparation) | `store.order.accepted` | screens/Order.tsx | `store.order.ready` |
| 36.05 | Suivi — prête | `store.order.ready` | screens/Order.tsx | `store.order.collected` |
| 36.06 | Suivi — un article non servi | `store.order.unavailableLine` | screens/Order.tsx | état de 36.05 |
| 36.07 | Suivi — retirée (invité) | `store.order.collected` | screens/Order.tsx | `store.order.eraseConfirm` |
| 36.08 | Suivi — annulation (dialogue) | `store.order.cancelConfirm` | screens/Order.tsx | `store.order.cancelledByCustomer` ; retour : `store.order.placed` |
| 36.09 | Suivi — annulée par le client | `store.order.cancelledByCustomer` | screens/Order.tsx |  |
| 36.10 | Suivi — annulée par le magasin (rupture) | `store.order.cancelledByStore` | screens/Order.tsx | état de 36.09 |
| 36.11 | Suivi — annulation refusée | `store.order.cancelRefused` | screens/Order.tsx | état de 36.08 |
| 36.12 | Suivi — effacement des coordonnées (dialogue) | `store.order.eraseConfirm` | screens/Order.tsx | `store.order.erased` ; retour : `store.order.collected` |
| 36.13 | Suivi — coordonnées effacées | `store.order.erased` | screens/Order.tsx |  |
| 36.14 | Suivi — effacement impossible (hors ligne) | `store.order.eraseFailed` | screens/Order.tsx | état de 36.13 |
| 36.15 | Suivi — commande introuvable | `store.order.notFound` | screens/Order.tsx | `store.home.orderingOpen` ; état de 36.02 |
| 36.16 | Suivi — hors ligne | `store.order.error` | screens/Order.tsx | état de 36.02 |

## 37 Boutique — Compte

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 37.01 | Connexion — formulaire | `store.account.signIn` | screens/Account.tsx, components/AccountForm.tsx | `store.account.orders`, `store.account.signUp` |
| 37.02 | Connexion — champs manquants | `store.account.signInErrors` | screens/Account.tsx, components/AccountForm.tsx | état de 37.01 |
| 37.03 | Connexion — identifiants refusés | `store.account.badCredentials` | screens/Account.tsx, components/AccountForm.tsx | état de 37.01 |
| 37.04 | Connexion — en cours | `store.account.signingIn` | screens/Account.tsx, components/AccountForm.tsx | état de 37.01 |
| 37.05 | Création de compte — formulaire | `store.account.signUp` | screens/Account.tsx, components/AccountForm.tsx | `store.account.orders`, `store.privacy.server` |
| 37.06 | Création de compte — erreurs de saisie | `store.account.signUpErrors` | screens/Account.tsx, components/AccountForm.tsx | état de 37.05 |
| 37.07 | Création de compte — compte non créé | `store.account.signUpFailed` | screens/Account.tsx, components/AccountForm.tsx | état de 37.05 |
| 37.08 | Mon compte — connecté, avec commandes | `store.account.orders` | screens/Account.tsx, components/PasswordForm.tsx | `store.order.ready`, `store.account.passwordDone`, `store.account.eraseConfirm` |
| 37.09 | Mon compte — chargement | `store.account.loading` | screens/Account.tsx | état de 37.08 |
| 37.10 | Mon compte — commandes en cours de chargement | `store.account.ordersLoading` | screens/Account.tsx, components/PasswordForm.tsx | état de 37.08 |
| 37.11 | Mon compte — aucune commande | `store.account.noOrders` | screens/Account.tsx, components/PasswordForm.tsx | état de 37.08 |
| 37.12 | Mon compte — commandes indisponibles | `store.account.ordersError` | screens/Account.tsx, components/PasswordForm.tsx | état de 37.08 |
| 37.13 | Mot de passe — modifié | `store.account.passwordDone` | components/PasswordForm.tsx |  |
| 37.14 | Mot de passe — champs manquants | `store.account.passwordErrors` | components/PasswordForm.tsx | état de 37.13 |
| 37.15 | Mot de passe — mot de passe actuel incorrect | `store.account.passwordWrong` | components/PasswordForm.tsx | état de 37.13 |
| 37.16 | Mot de passe — non modifié (hors ligne) | `store.account.passwordFailed` | components/PasswordForm.tsx | état de 37.13 |
| 37.17 | Suppression — confirmation (dialogue) | `store.account.eraseConfirm` | screens/Account.tsx | `store.account.erased` ; retour : `store.account.orders` |
| 37.18 | Suppression — données supprimées | `store.account.erased` | screens/Account.tsx, components/AccountForm.tsx |  |
| 37.19 | Session — session expirée | `store.account.expired` | screens/Account.tsx, components/AccountForm.tsx | état de 37.01 |
| 37.20 | Mon compte — comptes pas encore ouverts | `store.account.unavailable` | screens/Account.tsx | `store.home.notice` ; état de 37.01 |

## 38 Boutique — Vos données

| N° | Écran — état | Id | Source (`apps/store/src/`) | Suite |
| --- | --- | --- | --- | --- |
| 38.01 | Vos données — durée de conservation connue | `store.privacy.server` | screens/Privacy.tsx | `store.home.orderingOpen` |
| 38.02 | Vos données — durée de conservation non fournie | `store.privacy.demo` | screens/Privacy.tsx | état de 38.01 |

## Commun à tous les écrans

En-tête (`App.tsx` : nom du magasin, recherche, compte, panier avec compteur) et pied de page
(adresse, horaires, « En magasin »). L'écran de chargement et les erreurs de chargement n'ont ni
l'un ni l'autre.

## États non atteignables ou non distincts

- « Aucun créneau libre ce jour » (`SlotPicker`) : les jours sont construits à partir des créneaux
  libres, un jour sans créneau n'existe pas. « Créneau complet » est le refus à l'envoi
  (`checkout.slotTaken`).
- La notice « Vos données » ouverte depuis un formulaire s'ouvre dans un nouvel onglet : c'est
  l'écran `privacy.server`.
- Focus, survol et défilement du bandeau d'accueil : non capturés (mouvement réduit).
