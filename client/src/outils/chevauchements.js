// Répartition des rendez-vous qui se chevauchent dans une colonne de
// l'agenda. Fonction pure (testée : chevauchements.test.js).

/** « 09:30:00 » -> 570 */
const minutes = (h) => {
  const [a, b] = String(h).split(':').map(Number);
  return a * 60 + b;
};

const reel = (r) => [minutes(r.heure), minutes(r.heure) + r.duree];

/**
 * Un rendez-vous hors de la plage affichée (le jeu d'essai en a un à 8 h 30)
 * est ramené au bord de la grille, avec une hauteur minimale, pour rester
 * visible sans déborder sur les en-têtes. Son texte garde l'heure réelle.
 * @returns {[number, number]} [début, fin] affichés, en minutes
 */
export function ramener(debut, duree, borneDebut, borneFin, minimum) {
  const d = Math.min(Math.max(debut, borneDebut), borneFin - minimum);
  const f = Math.min(Math.max(debut + duree, d + minimum), borneFin);
  return [d, f];
}

/**
 * Chevauchements : les rendez-vous d'une colonne sont groupés en grappes
 * (chaînes de chevauchement) ; dans une grappe, chacun prend la première
 * voie libre, et toute la grappe se partage la largeur en parts égales.
 * @param intervalle (r) => [début, fin] en minutes ; par défaut l'heure et la durée réelles
 * @returns {Map<string, {voie:number, voies:number}>}
 */
export function disposer(rendezVous, intervalle = reel) {
  const tries = rendezVous
    .map((r) => ({ id: r.id, i: intervalle(r) }))
    .sort((a, b) => a.i[0] - b.i[0] || b.i[1] - a.i[1]);
  const place = new Map();
  let grappe = [];
  let finGrappe = -1;
  const fermer = () => {
    const voies = Math.max(1, ...grappe.map((g) => g.voie + 1));
    grappe.forEach((g) => place.set(g.id, { voie: g.voie, voies }));
    grappe = [];
  };
  for (const r of tries) {
    const [debut, fin] = r.i;
    if (grappe.length && debut >= finGrappe) fermer();
    const finsParVoie = [];
    grappe.forEach((g) => (finsParVoie[g.voie] = Math.max(finsParVoie[g.voie] ?? 0, g.fin)));
    let voie = 0;
    while (finsParVoie[voie] !== undefined && finsParVoie[voie] > debut) voie++;
    grappe.push({ id: r.id, voie, fin });
    finGrappe = grappe.length === 1 ? fin : Math.max(finGrappe, fin);
  }
  if (grappe.length) fermer();
  return place;
}
