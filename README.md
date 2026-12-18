# Food Lab

Application web installable (PWA) : génère 4 recettes à partir du stock de la maison, adaptées à l'activité sportive du jour, avec alertes de dates et de courses.

- Données : stockées uniquement sur le téléphone (localStorage). Aucune donnée personnelle dans ce dépôt.
- IA : appels directs à l'API Claude avec la clé de l'utilisateur, saisie dans Réglages et gardée sur l'appareil.
- Installation iPhone : Safari → Partager → Sur l'écran d'accueil.
- `vendor/anthropic.js` : bundle de `@anthropic-ai/sdk` 1.17.0 (esbuild).
