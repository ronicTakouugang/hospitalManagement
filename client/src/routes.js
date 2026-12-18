import { matchPath } from 'react-router-dom';

// Métadonnées des écrans : le titre de l'en-tête, la flèche de retour et
// les outils (recherche, notifications) viennent d'ici, jamais de l'écran.
//  - retour : page de repli quand l'historique ne permet pas de revenir ;
//  - outils : false pour les formulaires (Annuler / Enregistrer à la place).
export const ECRANS = [
  { motif: '/tableau-de-bord', titre: (role) => (role === 'patient' ? 'Accueil' : 'Tableau de bord') },
  { motif: '/mon-profil', titre: 'Mon profil' },
  { motif: '/patients/nouveau', titre: 'Nouvelle fiche patient', retour: () => '/tableau-de-bord', outils: false },
  { motif: '/patients/:dossier/modifier', titre: 'Modifier la fiche patient', retour: (p) => `/patients/${p.dossier}`, outils: false },
  { motif: '/patients/:dossier/ordonnance', titre: 'Rédiger une ordonnance', retour: (p) => `/patients/${p.dossier}`, outils: false },
  { motif: '/patients/:dossier', titre: 'Dossier patient', retour: () => '/tableau-de-bord' },
  { motif: '/ordonnances/:numero', titre: 'Ordonnance', retour: () => '/tableau-de-bord' },
  { motif: '/rendez-vous/nouveau', titre: 'Prendre un rendez-vous', retour: () => '/tableau-de-bord' },
  { motif: '/referentiels/:liste?', titre: 'Référentiels' },
  { motif: '/agenda', titre: 'Agenda' },
  { motif: '/unites/:code?', titre: 'Unités et lits' },
  { motif: '/inscription', titre: 'Créer mon espace patient', retour: () => '/', outils: false },
];

/** Écran correspondant à une adresse : { titre, retour, outils }. */
export function ecran(pathname, role) {
  for (const e of ECRANS) {
    const m = matchPath(e.motif, pathname);
    if (m) {
      return {
        titre: typeof e.titre === 'function' ? e.titre(role) : e.titre,
        retour: e.retour ? e.retour(m.params) : null,
        outils: e.outils !== false,
      };
    }
  }
  return { titre: '', retour: null, outils: true };
}
