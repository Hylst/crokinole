# TODO de Crokinole

Audit fait le 2026-08-02 sur l'export brut (`crokinole-disc-flicking-game`), suivi d'une
passe QA navigateur (Playwright + Chromium) avec vérification réelle du correctif et de la
mécanique centrale.

---

## ✅ Corrigé — repositionnement du palet sans limite de côté

- [x] **Le repositionnement du palet avant tir (glisser sur le bord du plateau) n'avait
  aucune contrainte angulaire.** `handlePointerDown` et `handlePointerMove` calculaient
  l'angle directement depuis la position du clic (`Math.atan2(y - CENTER, x - CENTER)`),
  avec uniquement un bornage de la distance radiale. Un joueur pouvait donc glisser son
  palet n'importe où sur les 360° du cercle, y compris carrément dans la zone de départ de
  l'adversaire, ce que l'énoncé des règles en jeu ne permet pourtant pas (« repositionnez
  votre palet sur le bord avant de tirer » suppose implicitement son propre côté). Corrigé
  par une fonction `clampAngleToOwnHalf` qui borne le repositionnement à ±90° autour de la
  base du joueur courant (haut du plateau pour le joueur 1, bas pour le joueur 2), appliquée
  aux deux points d'entrée du geste. **Vérifié sur l'application réelle** : un clic visant
  l'angle brut du côté adverse (~90°, base du joueur 2) alors que c'est au joueur 1 de jouer
  (base 270°) place le palet exactement à 180°, soit la limite de son propre demi-cercle la
  plus proche du point visé, confirmé par lecture directe de la position du palet après le
  clic (pas seulement par lecture de code).

## ✅ Corrigé — tirets longs

- [x] Deux tirets longs (`—`) : un dans un commentaire de code (description du trou
  central), un dans la bannière de tour affichée au joueur (« JOUEUR ROUGE — À VOUS DE
  JOUER »). Remplacés par des deux-points, en conformité avec la règle du dépôt.

## ✅ La passe QA navigateur

- [x] 0 erreur console, 0 exception non gérée
- [x] **Mécanique centrale observée réellement** : partie 2 joueurs lancée, palet prêt
  positionné correctement selon le joueur actif, tir déclenché par un vrai geste
  glisser-relâcher, transition de phase `ready → settling → ready` observée, compteur de
  palets restants décrémenté de 1 pour le bon joueur, tour repassé au joueur suivant
- [x] **Correctif du repositionnement vérifié par lecture directe de l'angle réel du palet
  après le clic**, pas seulement par lecture de code (voir ci-dessus)
- [x] Zone de score atteignable confirmée : un tir léger et contrôlé (faible recul) atterrit
  bien dans la zone valide, jusqu'au trou central (20 points observés directement sur
  l'état du jeu) — un tir trop puissant sur un plateau vide peut en revanche traverser tout
  le plateau et finir dans le fossé extérieur (0 point, palet retiré), comportement de
  physique attendu et cohérent avec le vrai jeu (un tir trop fort sans obstacle part dans le
  fossé), pas un bug
- [x] Modale « ℹ️ Infos » : ouverture, contenu (stack technique visible), fermeture
  vérifiés
- [x] Aucun débordement horizontal en 390×844 (voir correctif ci-dessous)

## ✅ Corrigé — débordement horizontal mobile sur l'en-tête

- [x] **Non détecté lors de la première passe QA** (checklist cochée trop vite sans avoir
  réellement chargé la page en 390×844), le check mobile n'a été fait que plus tard, pendant
  la vérification finale d'intégration au monorepo — et a révélé un vrai débordement de
  156 px (`scrollWidth` 546 contre 390 de viewport). Cause : la rangée de boutons de l'en-tête
  (Musique, Effets, Règles, **Infos** — ce dernier ajouté pour la modale « Comment ce jeu a
  été fait », portant le total à 5 boutons) était en `flex` simple sans `flex-wrap`, donc ne
  passait jamais à la ligne sur écran étroit. Corrigé en ajoutant `flex-wrap` (+ `gap-y-2`)
  au conteneur d'en-tête et au groupe de boutons. Vérifié réellement en 390×844 après
  correctif : `document.body.scrollWidth === document.documentElement.clientWidth` (390),
  capture d'écran à l'appui, boutons sur deux lignes proprement.

### Méthode de vérification

Instrumentation temporaire `window.__qa` (miroir direct de l'état du jeu `game`), mise à
jour par un `useEffect` classique — retirée avant le build final. **Piège rencontré** : le
premier essai de test du correctif de repositionnement s'est appuyé sur une mauvaise
supposition de repère (confondre le haut et le bas du plateau dans le mapping angle/écran),
ce qui faisait cliquer par erreur dans la propre moitié du joueur au lieu de viser le côté
adverse — le test « passait » sans avoir rien vérifié. Corrigé en calculant précisément
l'angle brut attendu à chaque point de clic avant de lancer le script, puis en confirmant
que le joueur 1 (base 270°, palet en haut du plateau) donne bien un angle borné à 180° en
visant vers le bas (côté adverse, angle brut ~90°).

---

## ⬜ Idées d'amélioration (non corrigées, notes d'audit)

- [ ] La puissance de tir est très sensible (`FRICTION = 0.986` par sous-étape, distance de
  roulement totale ≈ puissance / 0.014) : un recul de glissé de 40 à 90 px envoie déjà le
  palet à ~550 px de roulement potentiel, largement plus que le diamètre du plateau (550 px
  pour un rayon de 275). Sur un plateau vide (premier tir d'une manche), un tir visé au
  centre avec une puissance moyenne finit donc facilement dans le fossé faute d'obstacle
  pour l'arrêter. C'est cohérent avec le vrai crokinole (un tir trop fort sans rien pour le
  freiner part loin), mais ça peut surprendre un nouveau joueur qui s'attendrait à ce qu'un
  tir « moyen » reste sur le plateau. Non corrigé : c'est un choix d'équilibrage, pas un
  bug, et il sort du périmètre du correctif demandé.

## Audit du 27/11/2026

- [ ] Ajouter des commandes clavier ou documenter une jouabilité souris/tactile uniquement.
