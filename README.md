# Crokinole

**Ça part au quart de tour. Visez le centre, ejectez l'adversaire.**

Joue ici : [games.hylst.fr/crokinole/](https://games.hylst.fr/crokinole/)

![Crokinole](og-image.png)

## Comment on joue

Glissez-relâchez depuis votre palet pour le lancer vers le centre du plateau. Avant de
tirer, vous pouvez glisser sur le bord pour repositionner votre palet où vous voulez, mais
uniquement sur votre propre moitié du cercle. 5 manches, 8 palets chacun par manche. Un
palet qui tombe dans le trou central vaut 20 points ; un palet qui finit dans le fossé
extérieur ne compte pas.

## Contrôles

| Action | Effet |
|--------|-------|
| Glisser-relâcher depuis le palet prêt | Lancer (direction et puissance selon le geste) |
| Glisser depuis le bord du plateau | Repositionner le palet avant de tirer (son demi-cercle uniquement) |
| Bouton « Règles » | Rappel des règles en jeu |
| Bouton « ℹ️ Infos » | Stack technique, graphismes, physique |

## Ce qu'il y a dedans

- Mode 2 joueurs local ou contre l'IA
- Physique de collision cercle-cercle avec friction et rebond sur le bord circulaire
- 5 manches, 8 palets par joueur et par manche, score par anneaux (5/10/15/20 points)
- Repositionnement du palet borné à son propre demi-cercle avant chaque tir
- Effets sonores synthétisés, particules de poussière et d'impact

## L'arborescence

```
crokinole-game-development/
├── index.html          # template + bloc SEO
├── vite.config.ts      # base '/crokinole/' + singlefile
├── public/
│   ├── favicon.png
│   ├── og-image.png / og-image.webp
│   └── icon.webp        # carte du menu, 128x128
└── src/
    ├── main.tsx
    ├── App.tsx           # état du jeu, boucle physique/rendu, UI
    ├── audio.ts           # effets sonores synthétisés
    ├── particles.ts        # poussière, éclats, ondes de choc
    └── utils/cn.ts
```

## Dev

```bash
npm install
npm run dev       # http://localhost:5173/
npm run build     # dist/index.html, un seul fichier
npm run preview
```

## Stack

React 19, TypeScript 5.9 (strict), Tailwind CSS 4, Vite 7, vite-plugin-singlefile.

## Licence

AGPL-3.0-or-later, Geoffroy Streit (Hylst). Voir `LICENSE`.
