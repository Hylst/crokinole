# Structure de Crokinole

## Arborescence

```
crokinole-game-development/
├── index.html              # template Vite + bloc SEO (lang=fr)
├── package.json            # crokinole v0.0.0
├── vite.config.ts          # base '/crokinole/', react + tailwind + singlefile
├── tsconfig.json
├── .gitignore                 # deps, secrets, fichiers d'agents IA
├── about.md / README.md / structure.md / features.md / todo.md / changelog.md
├── public/
│   ├── favicon.png
│   ├── og-image.png / og-image.webp
│   └── icon.webp             # carte du menu, 128x128
└── src/
    ├── main.tsx
    ├── index.css
    ├── App.tsx                    # état du jeu (reducer-like via setGame), boucle
    │                              # requestAnimationFrame (physique + dessin), UI, modales
    ├── audio.ts                  # effets sonores synthétisés Web Audio
    └── particles.ts               # système de particules (poussière, éclats, ondes de choc)
```

## Boucle de jeu (`App.tsx`)

Une seule boucle `requestAnimationFrame` (fonction `render`) gère à la fois la physique
(pendant la phase `settling`, deux sous-étapes de `physicsStep` par frame pour la
stabilité) et le dessin sur le `<canvas>`. L'état courant est lu via `gameRef.current`
plutôt que capturé dans la closure du callback, pour rester à jour sans redémarrer la
boucle à chaque rendu.

`physicsStep` applique une friction exponentielle (`FRICTION = 0.986` par sous-étape) à
chaque palet, résout les collisions cercle-cercle entre palets (correction de chevauchement
+ restitution élastique 0.88), et fait rebondir tout palet sortant du cercle du plateau par
réflexion de son vecteur vitesse sur la normale du bord (perte d'énergie 14 % par rebond).
Un palet dont la distance au centre dépasse `VALID_RADIUS` en fin de tir (`processEndOfShot`)
est retiré du jeu sans marquer de points, comme le fossé extérieur d'un vrai plateau.

## Placement et tir (`handlePointerDown` / `handlePointerMove` / `handlePointerUp`)

Deux gestes distincts partagent le même palet « prêt » :
- **Repositionnement** (zone proche du bord) : l'angle suit le pointeur, mais est borné à
  ±90° autour de la base du joueur courant (`clampAngleToOwnHalf`) pour rester sur son
  propre demi-cercle. **Avant correctif, cette borne n'existait pas** — voir `todo.md`.
- **Tir** (glisser-relâcher depuis le palet) : la direction et la puissance du lancer sont
  calculées à la libération, proportionnelles à la distance entre la position de départ du
  glissé et le palet (`power = min(len / 5.2, MAX_FLICK_POWER)`).

## Build

`vite-plugin-singlefile` inline le JS et le CSS dans `index.html` (~252 Ko). Le `dist/`
contient en plus `favicon.png`, `og-image.png/webp` et `icon.webp` copiés depuis `public/`.
`base: '/crokinole/'` fait résoudre ces assets sous `https://games.hylst.fr/crokinole/`.
