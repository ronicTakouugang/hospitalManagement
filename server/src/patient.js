// Règles communes aux fiches patient : création par la secrétaire,
// modification, inscription en ligne et « Mon profil ». Le serveur refait
// toujours la validation, même si l'interface empêche déjà l'envoi.

import { premiereLigne } from './db.js';

export function texte(v) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
}

/** Téléphone français : 10 chiffres (espaces, points, tirets tolérés), ou +33.
 *  Renvoie '' si vide, null si invalide, sinon le numéro formaté. */
export function telephone(v) {
  const brut = texte(v);
  if (!brut) return '';
  const chiffres = brut.replace(/[\s.-]/g, '').replace(/^\+33/, '0');
  if (!/^0\d{9}$/.test(chiffres)) return null;
  return chiffres.replace(/(\d{2})(?=\d)/g, '$1 ');
}

/** Numéro de sécurité sociale : 13 caractères + clé de contrôle sur 2
 *  chiffres (97 - numéro modulo 97 ; 2A et 2B valent 19 et 18 pour la Corse).
 *  Renvoie '' si vide, null si invalide, sinon les 15 caractères sans espace. */
export function numeroSecu(v) {
  const brut = texte(v).replace(/\s/g, '').toUpperCase();
  if (!brut) return '';
  if (!/^[1-8]\d{4}(\d{2}|2A|2B)\d{6}\d{2}$/.test(brut)) return null;
  const corps = BigInt(brut.slice(0, 13).replace('2A', '19').replace('2B', '18'));
  const cle = 97n - (corps % 97n);
  return Number(brut.slice(13)) === Number(cle) ? brut : null;
}

export function dateValide(v) {
  const t = texte(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const d = new Date(`${t}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t ? null : t;
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Adresse déjà prise par un autre patient, ou par un membre du personnel
 *  (la connexion cherche d'abord dans le personnel). */
export async function emailPris(email, dossierExclu = null) {
  return Boolean(
    await premiereLigne(
      `SELECT 1 FROM PATIENT WHERE LOWER(email_patient) = $1 AND num_dossier IS DISTINCT FROM $2
        UNION ALL
       SELECT 1 FROM PERSONNEL WHERE LOWER(email_pro) = $1`,
      [email, dossierExclu],
    ),
  );
}

/**
 * Valide les champs d'une fiche. `identite` : false pour « Mon profil »,
 * où le nom, la naissance, le sexe et la sécurité sociale ne se modifient pas.
 * Renvoie { valeurs, erreurs } ; erreurs est vide si tout va bien.
 */
export async function validerFiche(corps, { identite = true, emailObligatoire = false, dossier = null, aujourdhui } = {}) {
  const b = corps ?? {};
  const erreurs = {};
  const v = {
    numeroVoie: texte(b.numeroVoie),
    libelleVoie: texte(b.libelleVoie),
    codeInsee: texte(b.codeInsee),
    email: texte(b.email).toLowerCase(),
    contactUrgence: texte(b.contactUrgence),
    telephone: telephone(b.telephone),
    telephoneUrgence: telephone(b.telephoneUrgence),
  };

  if (identite) {
    v.nom = texte(b.nom);
    v.prenom = texte(b.prenom);
    v.dateNaissance = dateValide(b.dateNaissance);
    v.sexe = b.sexe === 'M' || b.sexe === 'F' ? b.sexe : '';
    v.numSecu = numeroSecu(b.numSecu);

    if (!v.nom) erreurs.nom = 'Indiquez le nom.';
    else if (v.nom.length > 50) erreurs.nom = '50 caractères au plus.';
    if (!v.prenom) erreurs.prenom = 'Indiquez le prénom.';
    else if (v.prenom.length > 50) erreurs.prenom = '50 caractères au plus.';
    if (!v.dateNaissance) erreurs.dateNaissance = 'Indiquez une date de naissance valide.';
    else if (v.dateNaissance > aujourdhui || v.dateNaissance < '1900-01-01') {
      erreurs.dateNaissance = 'Cette date de naissance ne semble pas possible.';
    }
    if (!v.sexe) erreurs.sexe = 'Choisissez le sexe.';
    if (v.numSecu === '') erreurs.numSecu = 'Indiquez le numéro de sécurité sociale.';
    else if (v.numSecu === null) erreurs.numSecu = 'Ce numéro ne correspond pas à un numéro de sécurité sociale valide (15 caractères, clé comprise).';
  }

  // numero_voie est NOT NULL dans le schéma mais facultatif pour l'usager :
  // une chaîne vide est enregistrée quand il n'y a pas de numéro.
  if (v.numeroVoie.length > 10) erreurs.numeroVoie = '10 caractères au plus.';
  if (!v.libelleVoie) erreurs.libelleVoie = 'Indiquez la voie.';
  else if (v.libelleVoie.length > 100) erreurs.libelleVoie = '100 caractères au plus.';
  if (v.telephone === '') erreurs.telephone = 'Indiquez un numéro de téléphone.';
  else if (v.telephone === null) erreurs.telephone = 'Ce numéro ne semble pas valide (10 chiffres).';

  if (!v.email) {
    if (emailObligatoire) erreurs.email = "L'adresse e-mail est nécessaire pour l'espace en ligne.";
  } else if (v.email.length > 100 || !EMAIL.test(v.email)) erreurs.email = "Cette adresse e-mail n'est pas valide.";
  else if (await emailPris(v.email, dossier)) erreurs.email = 'Cette adresse est déjà utilisée par un autre compte.';

  if (v.contactUrgence.length > 100) erreurs.contactUrgence = '100 caractères au plus.';
  if (v.telephoneUrgence === null) erreurs.telephoneUrgence = 'Ce numéro ne semble pas valide (10 chiffres).';
  if (v.contactUrgence && v.telephoneUrgence === '') erreurs.telephoneUrgence = 'Indiquez le numéro de cette personne.';
  if (!v.contactUrgence && v.telephoneUrgence) erreurs.contactUrgence = 'Indiquez le nom de cette personne.';

  // Une commune désactivée n'est plus proposée, mais un patient qui y habite
  // déjà garde son adresse quand on modifie le reste de sa fiche.
  const ville =
    v.codeInsee &&
    (await premiereLigne(
      `SELECT 1 FROM VILLE v
        WHERE v.code_insee = $1
          AND (v.actif_ville OR EXISTS (SELECT 1 FROM PATIENT p WHERE p.num_dossier = $2 AND p.code_insee = v.code_insee))`,
      [v.codeInsee, dossier],
    ));
  if (!ville) erreurs.codeInsee = 'Choisissez la commune dans la liste.';

  return { valeurs: v, erreurs };
}

// ---------------------------------------------------------------------
// Département, déduit du code INSEE (VILLE n'a pas de colonne département)
// ---------------------------------------------------------------------
const DEPARTEMENTS = {
  '01': 'Ain', '02': 'Aisne', '03': 'Allier', '04': 'Alpes-de-Haute-Provence', '05': 'Hautes-Alpes',
  '06': 'Alpes-Maritimes', '07': 'Ardèche', '08': 'Ardennes', '09': 'Ariège', 10: 'Aube', 11: 'Aude',
  12: 'Aveyron', 13: 'Bouches-du-Rhône', 14: 'Calvados', 15: 'Cantal', 16: 'Charente',
  17: 'Charente-Maritime', 18: 'Cher', 19: 'Corrèze', '2A': 'Corse-du-Sud', '2B': 'Haute-Corse',
  21: "Côte-d'Or", 22: "Côtes-d'Armor", 23: 'Creuse', 24: 'Dordogne', 25: 'Doubs', 26: 'Drôme',
  27: 'Eure', 28: 'Eure-et-Loir', 29: 'Finistère', 30: 'Gard', 31: 'Haute-Garonne', 32: 'Gers',
  33: 'Gironde', 34: 'Hérault', 35: 'Ille-et-Vilaine', 36: 'Indre', 37: 'Indre-et-Loire', 38: 'Isère',
  39: 'Jura', 40: 'Landes', 41: 'Loir-et-Cher', 42: 'Loire', 43: 'Haute-Loire', 44: 'Loire-Atlantique',
  45: 'Loiret', 46: 'Lot', 47: 'Lot-et-Garonne', 48: 'Lozère', 49: 'Maine-et-Loire', 50: 'Manche',
  51: 'Marne', 52: 'Haute-Marne', 53: 'Mayenne', 54: 'Meurthe-et-Moselle', 55: 'Meuse', 56: 'Morbihan',
  57: 'Moselle', 58: 'Nièvre', 59: 'Nord', 60: 'Oise', 61: 'Orne', 62: 'Pas-de-Calais',
  63: 'Puy-de-Dôme', 64: 'Pyrénées-Atlantiques', 65: 'Hautes-Pyrénées', 66: 'Pyrénées-Orientales',
  67: 'Bas-Rhin', 68: 'Haut-Rhin', 69: 'Rhône', 70: 'Haute-Saône', 71: 'Saône-et-Loire', 72: 'Sarthe',
  73: 'Savoie', 74: 'Haute-Savoie', 75: 'Paris', 76: 'Seine-Maritime', 77: 'Seine-et-Marne',
  78: 'Yvelines', 79: 'Deux-Sèvres', 80: 'Somme', 81: 'Tarn', 82: 'Tarn-et-Garonne', 83: 'Var',
  84: 'Vaucluse', 85: 'Vendée', 86: 'Vienne', 87: 'Haute-Vienne', 88: 'Vosges', 89: 'Yonne',
  90: 'Territoire de Belfort', 91: 'Essonne', 92: 'Hauts-de-Seine', 93: 'Seine-Saint-Denis',
  94: 'Val-de-Marne', 95: "Val-d'Oise", 971: 'Guadeloupe', 972: 'Martinique', 973: 'Guyane',
  974: 'La Réunion', 976: 'Mayotte',
};

export function departement(codeInsee) {
  const c = String(codeInsee ?? '');
  if (c.startsWith('97')) return DEPARTEMENTS[c.slice(0, 3)] ?? '';
  return DEPARTEMENTS[c.slice(0, 2)] ?? '';
}

/** Numéro de sécurité sociale lisible : 1 62 03 93 048 002 88 */
export function secuLisible(n) {
  const s = String(n ?? '');
  return s.length === 15 ? `${s[0]} ${s.slice(1, 3)} ${s.slice(3, 5)} ${s.slice(5, 7)} ${s.slice(7, 10)} ${s.slice(10, 13)} ${s.slice(13)}` : s;
}
