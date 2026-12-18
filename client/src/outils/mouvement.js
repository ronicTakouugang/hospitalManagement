// Mouvement orchestré (Motion). Les durées, courbes et distances sont lues
// dans tokens.css au chargement : une seule source de vérité.

function lire(nom) {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(nom).trim();
}

function ms(nom) {
  return Number.parseFloat(lire(nom)) / 1000;
}

function courbe(nom) {
  const m = lire(nom).match(/cubic-bezier\(([^)]+)\)/);
  return m ? m[1].split(',').map(Number) : 'easeOut';
}

let cache = null;

/** Jetons de mouvement, lus une fois. */
export function jetons() {
  if (cache) return cache;
  cache = {
    standard: ms('--duree-standard'),
    panneau: ms('--duree-panneau'),
    sortie: ms('--duree-sortie'),
    decalage: ms('--decalage-liste'),
    entree: courbe('--courbe-entree'),
    distance: Number.parseFloat(lire('--space-1')),
    distancePanneau: Number.parseFloat(lire('--space-3')),
  };
  return cache;
}

/** Apparition d'un élément de liste, décalé de 24 ms, plafonné à huit. */
export function apparitionListe(index, reduit) {
  const j = jetons();
  if (reduit) return { initial: false, animate: { opacity: 1, y: 0 } };
  return {
    initial: { opacity: 0, y: j.distance },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, transition: { duration: j.sortie, ease: 'easeOut' } },
    transition: { duration: j.standard, ease: j.entree, delay: Math.min(index, 8) * j.decalage },
  };
}

/** Entrée et sortie d'un panneau. */
export function apparitionPanneau(reduit) {
  const j = jetons();
  if (reduit) return { initial: false, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: 0 } } };
  return {
    initial: { opacity: 0, y: j.distancePanneau },
    animate: { opacity: 1, y: 0, transition: { duration: j.panneau, ease: j.entree } },
    exit: { opacity: 0, y: j.distance, transition: { duration: j.sortie, ease: 'easeOut' } },
  };
}

/** Réorganisation d'une liste filtrée (FLIP : transform uniquement). */
export function transitionDisposition(reduit) {
  const j = jetons();
  return reduit ? { duration: 0 } : { duration: j.standard, ease: j.entree };
}
