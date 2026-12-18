// Calcul des créneaux libres d'un médecin. Fonctions pures, sans base ni
// horloge : tout ce qui varie (rendez-vous, date du jour, heure courante)
// est passé en paramètre, ce qui les rend testables (creneaux.test.js).
// Le même module sert au serveur (qui fait foi) et à l'écran.
//
// Règles :
//  - consultations de 9 h à 17 h, un créneau toutes les 30 minutes
//    (le dernier commence à 16 h 30) ;
//  - du lundi au vendredi, hors jours fériés (le schéma ne décrit ni les jours
//    de consultation ni les fériés : voir database/requetes_rendez_vous.sql,
//    « manques du schéma ») ;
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

/**
 * Jours fériés en France métropolitaine. Constante dans le code : le schéma
 * n'a pas de table pour eux. Pâques, l'Ascension et la Pentecôte changent
 * chaque année : la liste est à prolonger avant 2028.
 */
export const JOURS_FERIES = {
  '2026-01-01': "Jour de l'an",
  '2026-04-06': 'Lundi de Pâques',
  '2026-05-01': 'Fête du Travail',
  '2026-05-08': 'Victoire 1945',
  '2026-05-14': 'Ascension',
  '2026-05-25': 'Lundi de Pentecôte',
  '2026-07-14': 'Fête nationale',
  '2026-08-15': 'Assomption',
  '2026-11-01': 'Toussaint',
  '2026-11-11': 'Armistice 1918',
  '2026-12-25': 'Noël',
  '2027-01-01': "Jour de l'an",
  '2027-03-29': 'Lundi de Pâques',
  '2027-05-01': 'Fête du Travail',
  '2027-05-06': 'Ascension',
  '2027-05-08': 'Victoire 1945',
  '2027-05-17': 'Lundi de Pentecôte',
  '2027-07-14': 'Fête nationale',
  '2027-08-15': 'Assomption',
  '2027-11-01': 'Toussaint',
  '2027-11-11': 'Armistice 1918',
  '2027-12-25': 'Noël',
};

export function estJourFerie(date) {
  return Object.hasOwn(JOURS_FERIES, date);
}

/** Jour de la semaine, 0 = dimanche. En UTC : la date ne glisse pas selon le fuseau. */
function jourSemaine(date) {
  const [a, m, j] = date.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j)).getUTCDay();
}

/** Lundi à vendredi, hors jours fériés. */
export function estJourOuvre(date) {
  const jour = jourSemaine(date);
  return jour >= 1 && jour <= 5 && !estJourFerie(date);
}

/** « AAAA-MM-JJ » décalé de n jours (calcul en UTC). */
export function decaler(date, n) {
  const [a, m, j] = date.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

/** Lundi de la semaine qui contient cette date. */
export function lundiDe(date) {
  return decaler(date, -((jourSemaine(date) + 6) % 7));
}

/** Les cinq jours affichés d'une semaine (lundi à vendredi, fériés compris). */
export function joursDeLaSemaine(lundi) {
  return [0, 1, 2, 3, 4].map((i) => decaler(lundi, i));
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
