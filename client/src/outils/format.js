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
