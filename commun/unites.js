// Unités de soins et lits : règles de saisie partagées par l'écran et le
// serveur (le serveur les rejoue toujours, l'écran s'en sert pour
// répondre tout de suite).
//
// Rappels du schéma (gestion_hospitaliere.sql) :
//  - UNITE.matricule_responsable est obligatoire et unique : une unité a
//    toujours un responsable, et un responsable ne dirige qu'une unité ;
//  - LIT a une clé (code_unite, num_lit) : le numéro est unique dans
//    l'unité ; type_lit est obligatoire (trois valeurs) ; num_chambre est
//    une colonne (il n'y a pas de table CHAMBRE) ;
//  - « occupé » n'est pas stocké : c'est un séjour sans date de sortie
//    sur ce lit. Seul lit_hors_service l'est.
// Aucune suppression, ni d'unité ni de lit.

export const TYPES_LIT = ['standard', 'soins continus', 'isolement'];
export const FONCTION_RESPONSABLE = "responsable d'unité";

// Tailles des colonnes du schéma
const MAX = { code: 10, libelle: 80, batiment: 30, telephone: 20, chambre: 10, lit: 10 };

const texte = (v) => (typeof v === 'string' ? v.trim() : '');

/** Numéro de lit : chambre, tiret, une à trois lettres ou chiffres (201-A). */
export const MOTIF_LIT = /^[0-9A-Z]{1,6}-[0-9A-Z]{1,3}$/;
const MOTIF_CHAMBRE = /^[0-9A-Z]{1,6}$/;
const MOTIF_CODE = /^[A-Z][A-Z0-9]{1,9}$/;
const MOTIF_TELEPHONE = /^[0-9 +().-]{6,20}$/;

/** Chambre d'un numéro de lit : la partie avant le tiret. */
export const chambreDe = (numero) => String(numero).split('-')[0];

/**
 * Prochain numéro libre dans une chambre : 203-A, 203-B… puis 203-C.
 * @param numeros numéros déjà pris dans l'unité
 */
export function prochainNumero(chambre, numeros) {
  const pris = new Set(numeros);
  for (let i = 0; i < 26; i++) {
    const n = `${chambre}-${String.fromCharCode(65 + i)}`;
    if (!pris.has(n)) return n;
  }
  return `${chambre}-`;
}

/**
 * Lit à créer. `numeros` (facultatif) : numéros déjà pris dans l'unité,
 * pour répondre avant l'envoi ; le serveur vérifie de toute façon.
 * @returns {{ valeurs, erreurs }}
 */
export function validerLit(brut, numeros = []) {
  const v = {
    chambre: texte(brut?.chambre).toUpperCase(),
    numero: texte(brut?.numero).toUpperCase(),
    type: texte(brut?.type),
    disponible: brut?.disponible !== false,
  };
  const e = {};
  if (!v.chambre) e.chambre = 'Choisissez la chambre.';
  else if (!MOTIF_CHAMBRE.test(v.chambre)) e.chambre = 'Une chambre se note en chiffres ou en lettres, sans espace (203).';

  if (!v.numero) e.numero = 'Indiquez le numéro du lit.';
  else if (v.numero.length > MAX.lit || !MOTIF_LIT.test(v.numero)) e.numero = 'Le numéro suit la forme chambre-lettre, par exemple 203-C.';
  else if (!e.chambre && chambreDe(v.numero) !== v.chambre) e.numero = `Le numéro commence par celui de la chambre : ${v.chambre}-…`;
  else if (numeros.includes(v.numero)) e.numero = `Le lit ${v.numero} existe déjà dans cette unité.`;

  if (!TYPES_LIT.includes(v.type)) e.type = 'Choisissez le type de lit.';
  return { valeurs: v, erreurs: e };
}

/**
 * Unité à créer ou modifier (le code ne se modifie pas).
 * @returns {{ valeurs, erreurs }}
 */
export function validerUnite(brut, { creation = false } = {}) {
  const etage = texte(String(brut?.etage ?? ''));
  const v = {
    code: texte(brut?.code).toUpperCase(),
    libelle: texte(brut?.libelle).replace(/\s+/g, ' '),
    batiment: texte(brut?.batiment).replace(/\s+/g, ' '),
    etage: /^-?\d{1,2}$/.test(etage) ? Number(etage) : null,
    telephone: texte(brut?.telephone) || null,
    responsable: texte(brut?.responsable),
  };
  const e = {};
  if (creation) {
    if (!v.code) e.code = 'Indiquez un code.';
    else if (!MOTIF_CODE.test(v.code)) e.code = 'De 2 à 10 lettres ou chiffres, en commençant par une lettre (GERIA).';
    if (!v.responsable) e.responsable = 'Choisissez le responsable.';
  }
  if (!v.libelle) e.libelle = "Indiquez le nom de l'unité.";
  else if (v.libelle.length > MAX.libelle) e.libelle = `${MAX.libelle} caractères au plus.`;
  if (!v.batiment) e.batiment = 'Indiquez le bâtiment.';
  else if (v.batiment.length > MAX.batiment) e.batiment = `${MAX.batiment} caractères au plus.`;
  if (v.etage === null) e.etage = "Indiquez l'étage (0 pour le rez-de-chaussée).";
  else if (v.etage < -5 || v.etage > 30) e.etage = "L'étage va de -5 à 30.";
  if (v.telephone && !MOTIF_TELEPHONE.test(v.telephone)) e.telephone = 'Un numéro de téléphone, par exemple 01 42 55 89 00.';
  return { valeurs: v, erreurs: e };
}

/** Taux d'occupation, comme le libellé « 3/6 » : occupés sur tous les lits. */
export function tauxOccupation({ occupes, lits }) {
  return lits > 0 ? occupes / lits : 0;
}
