# Food Lab

Application web installable (PWA) : génère 4 recettes à partir du stock de la maison, adaptées à l'activité sportive du jour, avec alertes de dates et de courses.

- Données : stockées uniquement sur le téléphone (localStorage). Aucune donnée personnelle dans ce dépôt : prénoms, goûts, avis, magasins et planning se règlent dans Réglages (v2.1) et restent sur l'appareil.
- IA : appels directs à l'API Claude avec la clé de l'utilisateur, saisie dans Réglages et gardée sur l'appareil.
- Installation iPhone : Safari → Partager → Sur l'écran d'accueil.
- `vendor/anthropic.js` : bundle de `@anthropic-ai/sdk` 1.17.0 (esbuild).
- Style commun des 3 applis (v1.9, validé le 20/12/2026) : toujours sombre, Food Lab en vert, onglets en bas, en haut de Cuisiner la séance du jour (AP) et la nuit (Sleep Lab).
- Lien avec Sport et Sommeil (v1.8) : à chaque ouverture, lecture d'un gist GitHub secret partagé avec Athlete Performance (`sport.json`) et Sleep Lab (`sleep.json`). Clé GitHub limitée aux gists, saisie dans Réglages et gardée sur l'appareil. Une saisie manuelle n'est jamais remplacée. Code : `mailbox.js` (identique dans les trois applis) et `foodbus.js`. Tests : `node ci/test-bus.js`.
- Stock et préparations (v2.0) : règles sans réseau dans `stocklib.js` (réserve petits-déj et goûters, séance à jour fixe, manquants avant le drive, rayons). Tests : `node ci/test-stock.js`, puis `node ci/test-page.js` (demande Playwright).
- Goûts, épices et menu contrôlé (v2.2) : règles sans IA dans `menulib.js`. Une note par personne (`note` = personne principale, `note2` = l'autre) ; « Mes épices » est une vue du stock (`ep`, `na`), jamais diminuée après une recette ; chaque menu est comparé aux 3 derniers (`fl-menus`) et contrôlé (plat répété, protéine deux fois de suite, légume, récupération), avec au plus une demande de correction à l'IA.
- Charge sportive (v2.2) : bloc facultatif `food` de `sport.json` (`v:1`, `pauses`, `days`), sinon `records` comme avant. Durée × difficulté ressentie, traduite en légère / moyenne / grosse (seuils simples dans `foodbus.js`), « inconnue » si une donnée manque. Pendant une pause basket, le planning de la semaine ne crée plus de séance de basket.
- Code-barres : lecteur du navigateur s'il existe, sinon `vendor/zxing.min.js` (`@zxing/library` 0.23.0, Apache-2.0), chargé seulement au premier scan. Seul le numéro du code-barres est envoyé à Open Food Facts (données sous licence ODbL) ; l'image reste sur le téléphone.
- La maison (v2.3) : `maisonlib.js`, sans réseau. Produits ménagers estimés entre deux comptages (moyennes pour 2, remplacées par le rythme mesuré après 14 jours) ; aliments consommés hors recettes retirés chaque jour du stock. Réglage en une fois : code `{"app":"foodlab","maison":[{"id":"lait","w":2000}]}` à coller dans Réglages. Tests : `node ci/test-maison.js`.
- Lecture du stock (v2.3) : nom principal d'un produit composé, pâtes par sorte, remarques et formats (« 2 boîtes de 120 g »), produits ouverts (`o`, `od`), niveau déduit de la quantité écrite.
- Code-barres (v2.3) : si Open Food Facts ne connaît pas le code, les bases sœurs (produits, beauté, animaux) sont interrogées ; sinon photo de l'emballage lue par l'IA, à la demande.
- Goûts à deux (v2.4) : listes « aime » et « n'aime pas » par personne (`profil.ouA`, `nonA`, `ouB`, `nonB`), gardées sur le téléphone. À deux, les refus de chacun sont écartés du plat commun ; un ingrédient refusé par une seule personne peut être servi à part (`a_part`, ou `pour` dans un menu). Contrôle sans IA dans `menulib.js` (`refused`, `shared`, `checkMenu`).
