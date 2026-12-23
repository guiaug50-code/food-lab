# Food Lab

Application web installable (PWA) : génère 4 recettes à partir du stock de la maison, adaptées à l'activité sportive du jour, avec alertes de dates et de courses.

- Données : stockées uniquement sur le téléphone (localStorage). Aucune donnée personnelle dans ce dépôt : prénoms, goûts, avis, magasins et planning se règlent dans Réglages (v2.1) et restent sur l'appareil.
- IA : appels directs à l'API Claude avec la clé de l'utilisateur, saisie dans Réglages et gardée sur l'appareil.
- Installation iPhone : Safari → Partager → Sur l'écran d'accueil.
- `vendor/anthropic.js` : bundle de `@anthropic-ai/sdk` 1.17.0 (esbuild).
- Style commun des 3 applis (v1.9, validé le 20/12/2026) : toujours sombre, Food Lab en vert, onglets en bas, en haut de Cuisiner la séance du jour (AP) et la nuit (Sleep Lab).
- Lien avec Sport et Sommeil (v1.8) : à chaque ouverture, lecture d'un gist GitHub secret partagé avec Athlete Performance (`sport.json`) et Sleep Lab (`sleep.json`). Clé GitHub limitée aux gists, saisie dans Réglages et gardée sur l'appareil. Une saisie manuelle n'est jamais remplacée. Code : `mailbox.js` (identique dans les trois applis) et `foodbus.js`. Tests : `node ci/test-bus.js`.
- Stock et préparations (v2.0) : règles sans réseau dans `stocklib.js` (réserve petits-déj et goûters, séance à jour fixe, manquants avant le drive, rayons). Tests : `node ci/test-stock.js`, puis `node ci/test-page.js` (demande Playwright).
- Code-barres : lecteur du navigateur s'il existe, sinon `vendor/zxing.min.js` (`@zxing/library` 0.23.0, Apache-2.0), chargé seulement au premier scan. Seul le numéro du code-barres est envoyé à Open Food Facts (données sous licence ODbL) ; l'image reste sur le téléphone.
