# M7 Pilot feedback: human review packet (version 0.0.2)

- Branch: `kilo/m7-pilot-feedback`, approved at review round 2 (`docs/reviews/m7-pilot-feedback-round-2.md`). Round 1 is in `docs/reviews/m7-pilot-feedback-round-1.md`.
- Plan: `docs/plans/m7-pilot-feedback.md` (your 20 items). Deferred items: `docs/plans/post-mvp-checklist.md`, M7-1 to M7-7.
- Version: 0.0.2, tag `v0.0.2`, release « Kilo 0.0.2 (pilote) ». User-facing changes: `CHANGELOG.md` section 0.0.2.
- CI on the reviewed commit `eb80e07`: run 49991722555, `checks` and `e2e` green.

## New release assets

In addition to the 0.0.1 assets: `kilo-serveur-0.0.2-windows-setup.exe`, `kilo-serveur-0.0.2-windows.msi`, `kilo-serveur-0.0.2-macos-arm64.dmg` (Apple Silicon) and `kilo-serveur-0.0.2-macos-x64.dmg` (Intel). All are listed in `SHA256SUMS`. The Windows and macOS Kilo Serveur builds have never run in CI before this release: the first release (or a « Run workflow » dry run) is the first real build. Check that the four files are present.

## What to try, by your item number

Start on an empty store. Réglages › « Charger un jeu d'essai » (Épicerie de vrac, then Primeur on another empty store).

1. Vente: the gear at the top right of the catalogue title row turns pinned-product editing on and off.
2. After loading the trial data: the dynamic zone is full; Clôture Z shows today's tickets; Retours lists refunds; Prix shows « Prix à valider (N) ».
3. Trial store only: tap a product sold by weight, then double-click the weight (or « Saisir le poids »), type 0,750 and add it. The line shows « Poids saisi » and a « Décision provisoire ». On a real (non-trial) store, nothing happens on double-click.
4. and 5. « Rechercher un produit » is fully readable; there is no quantity selector next to it.
6. and 7. The ticket line shows the quantity in a large pill; the header reads « 1 ligne ».
8. Remise: the « Anti-gaspi » and « Offre de la semaine » chips sit between the %/Montant switch and the keypad. Gestion › « Remises prédéfinies »: add, edit, move up or down, remove, save, then check the chips at the till. The preset name is kept in the signed sale but is not printed on the ticket (M7-3).
9. Side menu « Gestion »: « Caisse dynamique » is now there.
10. Réception: « Détail » on a validated delivery shows product, lot, DLC/DDM, quantity and purchase price. Conformité: « Détails du Z » shows the totals by payment method and by VAT rate, and the signature.
11. Stock: the loss icon is a downward trend; each row's gear opens that product's stock settings (low-stock threshold).
12. Stock: the « Sous le seuil » and « Par DLC » chips, combined with the search.
13. Stock › « Nouveau produit » (also reachable from Réception): the product appears at once in Stock and in the till catalogue.
14. Mobile app, see the next section.
15. Prix now opens on « Saisie manuelle et étiquettes »: search at the top; tap a price to edit it (Enter saves, Escape cancels); the confirmation appears next to the price.
16. Dropdown lists (supplier, product in the calculator): the text no longer touches the edge.
17. Every « … enregistré » confirmation appears next to the button and fades out after about 2.5 s.
18. Conformité: « Clôturé en retard » sits next to its date with space between them. A late Z is needed to see it.
19. At 1280 px and wider, the tiles fill the width of the catalogue.
20. Kilo Serveur, see below.

## Mobile app (item 14)

1. On a till, Réglages › « Application mobile » › « Afficher le QR ». You should see the QR, a 5-minute countdown, the server address, the one-time code and the « Texte de configuration » with « Copier le texte ».
2. Android (debug APK): on first start, « Scanner le QR de configuration », allow the camera, aim at the QR. The phone lands on Réception and sees nothing else (no till, no closing, no Prix or Gestion).
3. iOS (simulator build): there is no camera scan. Send the copied text to the phone, paste it into « Texte de configuration », then « Configurer cet appareil ».
4. « Se déconnecter » on the phone, then set it up again with a new code: it must be accepted, with the phone keeping the same identity.
5. Try an expired code (wait 5 minutes): « Ce code a expiré ».

Please confirm whether the camera scan works in the Android build on your phone. It depends on the WebView supporting `BarcodeDetector`, which could not be tested here.

## Kilo Serveur (item 20), Windows and macOS

1. Install PostgreSQL first (official installer).
2. Windows: run `kilo-serveur-0.0.2-windows-setup.exe`. SmartScreen warns: « Informations complémentaires » then « Exécuter quand même ». macOS: open the `.dmg`, drag « Kilo Serveur » into Applications, then right-click › Ouvrir the first time (Gatekeeper).
3. Open Kilo Serveur: the server starts by itself. The badge reads « Installation à terminer »; the window shows « Adresse à saisir dans l'app Kilo » and the « Code d'installation » (masked, with an eye button and Copier). Allow the firewall prompt for private networks.
4. In the Kilo app on a till: « Installer le serveur du magasin », paste the address and the code, finish the guided install. The badge then reads « En service » and the code disappears.
5. Close the window: it asks « Arrêter le serveur et quitter ? ». Reopen it: the server restarts on the same port. « Arrêter le serveur » stops it immediately, without asking. Tell us whether you want a confirmation there too (round-2 R2-F2).
6. Restart the computer: Kilo Serveur does not start by itself (M7-7). Open it again and check that the tills sync again.
7. Start a second program on port 3000 (or start Kilo Serveur twice): the « port occupé » message should appear in plain French, with « Détails ».

## Placeholders in force (« Décision provisoire »)

- M7-1 mobile setup QR (single-use 5-minute code, security review pending).
- M7-2 typed weight in trial stores only.
- M7-3 new optional fields in the signed sale (discount label, weight source).
- M7-4 mobile session without a PIN, no revocation screen; logging out does not revoke the token on the server.
- M7-5 Kilo Serveur unsigned; the server config holds secrets unencrypted; the setup code travels in http on the store network.
- M7-6 no camera scan on iOS.
- M7-7 no start at login.
- Earlier M6 items and fiscal items F1 to F16 are unchanged: not certified.

## Known minor follow-ups (not blocking)

- R2-F1: run by hand with `KILO_LAUNCHER=1` and no stdin, the server stops right after starting. Kilo Serveur is not affected. A doc fix is planned.
- R2-F2: the install guide suggests « Arrêter » asks for confirmation; it does not.
