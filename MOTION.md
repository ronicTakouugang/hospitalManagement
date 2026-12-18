# Mouvement — MediCare

Le mouvement sert à une chose : montrer d'où vient ce qui change. Rien ne bouge pour décorer.
Toutes les valeurs vivent dans `client/src/styles/tokens.css`. `client/src/outils/mouvement.js` les relit pour Motion, donc on ne les modifie qu'à un seul endroit.

## Durées

| Jeton | Valeur | Usage |
|---|---|---|
| `--duree-appui` | 80 ms | Appui sur un bouton : `scale(.98)` |
| `--duree-survol` | 120 ms | Changement de fond au survol |
| `--duree-standard` | 180 ms | Apparition d'une ligne, interrupteur, réorganisation d'une liste |
| `--duree-panneau` | 260 ms | Arrivée d'un panneau (formulaire de sortie), notifications |
| `--duree-sortie` | 140 ms | Toute sortie, toujours plus courte que l'entrée |

Aucune durée ne dépasse 300 ms.

## Courbes

- **Entrée** : `cubic-bezier(.32, .72, 0, 1)`. Le départ est rapide et l'arrivée douce, si bien que l'élément est déjà presque en place quand l'œil le trouve.
- **Sortie** : `ease-out`, plus courte que l'entrée. Ce qui part ne doit pas retenir l'attention.

## Ce qui anime quoi

| Situation | Outil | Détail |
|---|---|---|
| Survol, focus, appui, interrupteur | CSS (`etats.css`) | Seuls le fond, `transform` et `opacity` changent. Le survol ne touche ni la bordure ni la taille. |
| Carte cliquable au survol | CSS | `translateY(-1px)` au plus, avec un changement de fond. Jamais de `scale` sur une grande surface. |
| Listes (patients, lits, mouvements, rendez-vous) | Motion, composant `Cascade` | Apparition `opacity` + `y` (4 px), décalée de 24 ms par élément, plafonnée à huit éléments, soit 192 ms au plus. |
| Tableaux filtrés (puces) | Motion, composant `Tableau` | Les lignes restantes glissent à leur nouvelle place (FLIP, `transform` seulement). Les lignes retirées s'effacent en 140 ms. |
| Formulaire « Libérer le lit » | Motion, `AnimatePresence` | Il entre en montant de 12 px en 260 ms, et sort en 140 ms. |
| Notifications | Sonner | Ses transitions sont recalées sur les jetons. La hauteur n'est jamais animée, seulement `transform` et `opacity`. |

On n'anime que `transform` et `opacity`. Jamais `height`, `width`, `top` ni `box-shadow`.

## Ce qu'on n'utilise pas

- **Vaul** (panneaux coulissants) n'est pas installé. Aucun des six écrans n'a de tiroir ni de feuille : en ajouter un changerait la disposition, ce qui sort du périmètre de cette passe. Si un écran « Dossier patient » en tiroir arrive, Vaul sera le bon outil, avec `--duree-panneau` et la courbe d'entrée.
- Pas d'apparition au défilement, pas de parallaxe, pas de boucle infinie, pas de shimmer sur les squelettes : le squelette est statique et reprend la forme réelle de l'écran.

## Mouvement réduit

Avec `prefers-reduced-motion: reduce`, tout passe directement à son état final :

- en CSS, toutes les `transition` et `animation` de `.app` et de Sonner sont coupées (`!important`) ;
- avec Motion, `useReducedMotion()` remplace l'état initial par `initial: false` et annule la mise en page animée : les listes s'affichent d'un coup, rien ne reste invisible ;
- les notifications apparaissent et disparaissent sans glisser.

## Point connu

En pile, Sonner retire les notifications « arrière » avec une règle interne plus spécifique : 500 ms sur `opacity`. Ce cas reste au-dessus du plafond de 300 ms. Il ne se voit que lorsque plus de trois notifications s'empilent.
