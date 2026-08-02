# Changelog de Crokinole

Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versionnage
[SemVer](https://semver.org/lang/fr/).

## [1.0.0] 2026-08-02

Première version intégrable à Hylst.Games, partie d'un export brut audité puis corrigé.

### Ajouté
- Modale « ℹ️ Infos » (stack technique, graphismes, musique, interactions, architecture,
  physique) accessible depuis un bouton dans l'en-tête
- Bloc SEO complet dans `index.html` (description, keywords, og, twitter, robots,
  canonical) et `lang="fr"`
- `favicon.png` 32×32, `og-image.png` 1024×576 (capture réelle du jeu) et sa variante
  `og-image.webp`, `icon.webp` 128×128 pour la carte du menu
- `base: '/crokinole/'` dans `vite.config.ts`

### Modifié
- `package.json` : `react-vite-tailwind` v0.0.0 devenu `crokinole` v0.0.0
- Deux tirets longs (commentaire de code, bannière de tour) remplacés par des deux-points
  (règle du dépôt)

### Corrigé
- **Le repositionnement du palet avant tir n'avait aucune limite angulaire** : un joueur
  pouvait glisser son palet n'importe où sur les 360° du plateau, y compris dans la zone de
  l'adversaire. Ajout de `clampAngleToOwnHalf`, qui borne le repositionnement à ±90° autour
  de la base du joueur courant. Vérifié sur l'application réelle : viser le côté adverse
  place désormais le palet exactement à la limite de son propre demi-cercle.
- **Débordement horizontal en 390×844** : la rangée de boutons de l'en-tête (5 boutons avec
  l'ajout d'« Infos ») ne passait jamais à la ligne sur écran étroit. Repéré tardivement,
  pendant la vérification finale d'intégration au monorepo plutôt que la première passe QA.
  Corrigé avec `flex-wrap` sur l'en-tête et le groupe de boutons.

### Vérifié
- QA Playwright : partie 2 joueurs lancée, tir déclenché par un vrai geste, compteur de
  palets et tour de jeu confirmés après stabilisation physique, correctif du
  repositionnement confirmé par lecture directe de l'angle réel du palet (pas seulement par
  lecture de code), zone de score atteignable confirmée (tir léger jusqu'au centre observé),
  modale d'infos vérifiée. Aucun débordement horizontal en 390×844 confirmé après correctif,
  lors de la vérification finale d'intégration (`scrollWidth === clientWidth`).
