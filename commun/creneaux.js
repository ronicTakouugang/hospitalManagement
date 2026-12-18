// Calcul des créneaux libres d'un médecin. Fonctions pures, sans base ni
// horloge : tout ce qui varie (rendez-vous, date du jour, heure courante)
// est passé en paramètre, ce qui les rend testables (creneaux.test.js).
// Le même module sert au serveur (qui fait foi) et à l'écran.
//
// Règles :
//  - consultations de 9 h à 17 h, un créneau toutes les 30 minutes
//    (le dernier commence à 16 h 30) ;
//  - du lundi au vendredi (le schéma ne décrit pas les jours de consultation :
//    voir database/requetes_rendez_vous.sql, « manques du schéma ») ;
//  - un créneau est pris s'il chevauche un rendez-vous non annulé de ce
//    médecin, en tenant compte de sa durée : 45 minutes bloquent deux créneaux ;
//  - un rendez-vous annulé libère son temps, SAUF son heure de début exacte :
//    la contrainte uq_rdv_creneau (matricule, date_rdv, heure_rdv) porte aussi
//    sur les lignes annulées, la base refuserait donc l'insertion ;
//  - un jour passé n'a aucun créneau ; aujourd'hui, seuls ceux qui n'ont pas
//    encore commencé restent.

export const OUVERTURE = 9 * 60;
export const FERMETURE = 17 * 60;
export const PAS = 30;
/** Durée d'une consultation prise en ligne ou par le secrétariat. */
export const DUREE_CONSULTATION = 30;
const MIDI = 12 * 60;

/** « 09:30 » ou « 09:30:00 » -> 570. */
export function versMinutes(heure) {
  const [h, m] = String(heure).split(':').map(Number);
  return h * 60 + m;
}

/** 570 -> « 09:30 » (format du champ TIME). */
export function versHeure(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** Heures de début de tous les créneaux d'une journée, en minutes. */
export function grilleDuJour() {
  const grille = [];
  for (let m = OUVERTURE; m + DUREE_CONSULTATION <= FERMETURE; m += PAS) grille.push(m);
  return grille;
}

/** Lundi à vendredi. Calcul en UTC : la date ne glisse pas selon le fuseau. */
export function estJourOuvre(date) {
  const [a, m, j] = date.split('-').map(Number);
  const jour = new Date(Date.UTC(a, m - 1, j)).getUTCDay();
  return jour >= 1 && jour <= 5;
}

/**
 * Créneaux libres d'un médecin pour un jour.
 * @param {object} p
 * @param {string} p.date          « AAAA-MM-JJ »
 * @param {Array<{heure:string, duree:number, statut:string}>} p.rendezVous
 *        rendez-vous de ce médecin ce jour-là, tous statuts confondus
 * @param {string} p.aujourdhui    date du jour « AAAA-MM-JJ » (Paris)
 * @param {number} p.maintenant    minutes écoulées depuis minuit (Paris)
 * @returns {number[]} heures de début libres, en minutes, croissantes
 */
export function creneauxLibres({ date, rendezVous = [], aujourdhui, maintenant = 0 }) {
  if (date < aujourdhui || !estJourOuvre(date)) return [];
  const occupes = [];
  const debutsReserves = new Set();
  for (const r of rendezVous) {
    const debut = versMinutes(r.heure);
    debutsReserves.add(debut);
    if (r.statut !== 'annulé') occupes.push([debut, debut + Number(r.duree)]);
  }
  return grilleDuJour().filter((m) => {
    if (date === aujourdhui && m <= maintenant) return false;
    if (debutsReserves.has(m)) return false;
    const fin = m + DUREE_CONSULTATION;
    return !occupes.some(([a, b]) => m < b && fin > a);
  });
}

/**
 * Créneaux libres de chaque jour d'un mois, à partir des rendez-vous du
 * mois entier (une seule requête par mois affiché).
 * @param {object} p
 * @param {string} p.mois « AAAA-MM »
 * @param {Array<{date:string, heure:string, duree:number, statut:string}>} p.rendezVous
 * @returns {Record<string, number[]>} seulement les jours qui gardent un créneau
 */
export function disponibilitesDuMois({ mois, rendezVous = [], aujourdhui, maintenant = 0 }) {
  const [a, m] = mois.split('-').map(Number);
  const nbJours = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const parJour = new Map();
  for (const r of rendezVous) {
    if (!parJour.has(r.date)) parJour.set(r.date, []);
    parJour.get(r.date).push(r);
  }
  const resultat = {};
  for (let j = 1; j <= nbJours; j++) {
    const date = `${mois}-${String(j).padStart(2, '0')}`;
    const libres = creneauxLibres({ date, rendezVous: parJour.get(date), aujourdhui, maintenant });
    if (libres.length) resultat[date] = libres;
  }
  return resultat;
}

/** Sépare les créneaux du matin (avant midi) et de l'après-midi. */
export function decouper(creneaux) {
  return {
    matin: creneaux.filter((m) => m < MIDI),
    apresMidi: creneaux.filter((m) => m >= MIDI),
  };
}
