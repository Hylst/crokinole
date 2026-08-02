# Fonctionnalités de Crokinole

## Gameplay

- ✅ Mode 2 joueurs local et mode contre l'IA
- ✅ Lancer par glisser-relâcher, direction et puissance proportionnelles au geste
- ✅ Repositionnement du palet avant tir, limité à sa propre moitié de plateau
  (`clampAngleToOwnHalf` : borne à ±90° autour de la base du joueur)
- ✅ **Repositionnement désormais borné à son propre demi-cercle** (bug corrigé, voir
  todo.md) : impossible de replacer son palet du côté adverse
- ✅ Physique de collision cercle-cercle (palet contre palet) avec restitution élastique
- ✅ Rebond sur le bord circulaire du plateau par réflexion du vecteur vitesse
- ✅ Score par anneaux concentriques (5/10/15/20 points), 20 au centre exact
- ✅ Palet hors de la zone valide (fossé extérieur) retiré du jeu sans marquer de points
- ✅ 5 manches, 8 palets par joueur et par manche, écran de fin de partie

## Interface

- ✅ Modale « Règles » avec rappel des mécaniques
- ✅ Modale « ℹ️ Infos » : stack technique, graphismes, musique, interactions, architecture,
  physique
- ✅ Bannière de tour indiquant le joueur actif
- ✅ Compteur de palets restants par joueur, score en temps réel
- ✅ Aucun débordement horizontal en 390×844

## Audio et effets visuels

- ✅ Effets sonores synthétisés (lancer, impact, palet posé, 20 points, victoire) en Web
  Audio
- ✅ Particules de poussière au lancer, éclats et ondes de choc aux collisions fortes
- ✅ Tremblement d'écran proportionnel à la force d'impact

## Technique

- ✅ Build en un seul fichier (~252 Ko), fonctionne hors ligne
- ✅ Boucle unique `requestAnimationFrame` pour la physique et le rendu Canvas 2D
- ✅ Bloc SEO complet, favicon, og-image (capture réelle du jeu)
- ⬜ Pas de tests automatisés embarqués
