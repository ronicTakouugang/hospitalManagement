// Mise en forme pour l'affichage. Les âges et les durées sont calculés
// ici, au moment de l'affichage : ils ne sont jamais stockés.

/** « 2026-12-17 » -> objet Date à minuit, heure locale. */
function versDate(texte) {
  const [a, m, j] = texte.split('-').map(Number);
  return new Date(a, m - 1, j);
}

function aujourdhui() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function majusculeInitiale(texte) {
  return texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : '';
}

/** « 17 décembre 2026 » ou « jeudi 17 décembre 2026 ». */
export function dateFr(texte, { avecJour = false } = {}) {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: avecJour ? 'long' : undefined,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(versDate(texte));
}

/** « 09:30:00 » -> « 9 h 30 ». */
export function heureFr(texte) {
  const [h, m] = texte.split(':');
  return `${Number(h)} h ${m}`;
}

export function age(dateNaissance) {
  const naissance = versDate(dateNaissance);
  const jour = aujourdhui();
  let ans = jour.getFullYear() - naissance.getFullYear();
  const anniversairePasse =
    jour.getMonth() > naissance.getMonth() ||
    (jour.getMonth() === naissance.getMonth() && jour.getDate() >= naissance.getDate());
  if (!anniversairePasse) ans -= 1;
  return ans;
}

export function joursDepuis(texte) {
  return Math.round((aujourdhui() - versDate(texte)) / 86_400_000);
}

/** « aujourd'hui », « depuis 1 jour », « depuis 3 jours ». */
export function depuis(texte) {
  const n = joursDepuis(texte);
  if (n <= 0) return "depuis aujourd'hui";
  return n === 1 ? 'depuis 1 jour' : `depuis ${n} jours`;
}

/** « 13 décembre » (sans l'année). */
export function jourMois(texte) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(versDate(texte));
}

/** « 17 déc. » */
export function jourMoisCourt(texte) {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(versDate(texte));
}

/** « jeudi 17 décembre » */
export function jourComplet(texte) {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(
    versDate(texte),
  );
}

/** « 09:30:00 » -> 570 (minutes depuis minuit). */
export function minutes(heure) {
  const [h, m] = heure.split(':').map(Number);
  return h * 60 + m;
}

/** 570 -> « 9 h 30 » */
export function heureDepuisMinutes(total) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

/** Ajoute n jours à une date « AAAA-MM-JJ ». */
export function decalerJour(texte, n) {
  const d = versDate(texte);
  d.setDate(d.getDate() + n);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const jj = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${jj}`;
}

/** Nombre de jours entre deux dates « AAAA-MM-JJ » (b - a). */
export function ecartJours(a, b) {
  return Math.round((versDate(b) - versDate(a)) / 86_400_000);
}

/** « 4 jours », « 1 jour » */
export function jours(n) {
  return n === 1 ? '1 jour' : `${n} jours`;
}

/** « Bâtiment A », 2 -> « bâtiment A, étage 2 » ; abrege : « Bât. A, étage 2 ». */
export function emplacement(batiment, etage, { abrege = false } = {}) {
  const b = abrege ? batiment.replace(/^Bâtiment/i, 'Bât.') : batiment.replace(/^Bâtiment/, 'bâtiment');
  const e = etage === 0 ? 'rez-de-chaussée' : `étage ${etage}`;
  return `${b}, ${e}`;
}

/** Minutes écoulées depuis minuit, heure de Paris. */
export function maintenantMinutes() {
  const p = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const h = Number(p.find((x) => x.type === 'hour').value);
  const m = Number(p.find((x) => x.type === 'minute').value);
  return h * 60 + m;
}

/** « 1962-03-08 » -> « 08/03/1962 » */
export function dateCourte(texte) {
  const [a, m, j] = texte.split('-');
  return `${j}/${m}/${a}`;
}

/** « 3 au 5 octobre 2026 » ; sur deux mois : « 28 septembre au 2 octobre 2026 ». */
export function periode(debut, fin) {
  const [a1, m1, j1] = debut.split('-');
  const [a2, m2] = fin.split('-');
  if (a1 === a2 && m1 === m2) return `${Number(j1)} au ${dateFr(fin)}`;
  if (a1 === a2) return `${jourMois(debut)} au ${dateFr(fin)}`;
  return `${dateFr(debut)} au ${dateFr(fin)}`;
}

export const SORTIES = {
  domicile: 'sortie à domicile',
  transfert: 'transfert',
  'autre établissement': 'sortie vers un autre établissement',
};

export function minuscule(t) {
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
}

/** Numéro de sécurité sociale lisible : « 1 62 03 93 048 002 88 ». */
export function secuLisible(n) {
  const s = String(n ?? '').replace(/\s/g, '');
  if (s.length !== 15) return n ?? '';
  return `${s[0]} ${s.slice(1, 3)} ${s.slice(3, 5)} ${s.slice(5, 7)} ${s.slice(7, 10)} ${s.slice(10, 13)} ${s.slice(13)}`;
}

/** « Claire Martin » -> { prenom: 'Claire', nom: 'Martin' } (pour un monogramme). */
export function decouperNom(nomComplet) {
  const [prenom, ...reste] = String(nomComplet ?? '').split(' ');
  return { prenom, nom: reste.join(' ') };
}
