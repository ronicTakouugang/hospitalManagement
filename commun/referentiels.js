// =====================================================================
// Listes de référence : UNE configuration par table, lue à la fois par
// le serveur (requêtes, validation, génération des codes) et par
// l'interface (colonnes, formulaire, textes). Le tableau, le panneau et
// les routes sont génériques : ajouter une liste = ajouter une entrée ici.
//
// Les noms SQL (table, colonnes) ne quittent jamais ce fichier : ils
// servent au serveur à construire ses requêtes, l'interface n'affiche que
// les `titre` et `libelle`. Toutes les VALEURS passent en paramètres ($1…) ;
// seuls ces identifiants fixes, écrits ici, entrent dans le texte SQL.
//
// Prévu pour plus tard (non codé) : les listes du personnel et des patients
// tiendraient dans le même moule avec quatre ajouts :
//   - `depuis` : une clause FROM avec jointures (PERSONNEL ⋈ FONCTION…),
//     à la place de `table` seule ;
//   - `actif` vaut alors 'compte_actif' (même sens : inactif ≠ supprimé) ;
//   - `code.genere` deviendrait une séquence (PAT0001, P001…) ;
//   - de nouveaux `type` de champ : date, email, téléphone, liste liée.
// La recherche, le tri, la pagination, le filtre d'état, le compte
// d'utilisations et le panneau d'édition restent identiques.
// =====================================================================

/** Lignes par page, côté serveur (jamais la table entière). */
export const PAR_PAGE = 8;

/** Filtre d'état : valeur d'URL → libellé de la puce. */
export const ETATS = { tous: 'Tous', actifs: 'Actifs', desactives: 'Désactivés' };

const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Quatre premières lettres d'un libellé, en capitales sans accents. */
const lettres = (t, n = 4) => sansAccents(t).toUpperCase().replace(/[^A-Z]/g, '').slice(0, n);
const chiffres = (t) => t.replace(/\D/g, '');

const pluriel = (n, un, plusieurs) => (n > 1 ? plusieurs : un);

export const REFERENTIELS = {
  // -------------------------------------------------------------------
  fonctions: {
    titre: 'Fonctions',
    nom: { un: 'fonction', le: 'la fonction', ce: 'cette fonction', feminin: true },
    table: 'FONCTION',
    cle: 'code_fonction',
    actif: 'actif_fonction',
    colonnes: [
      { champ: 'code', titre: 'Code', sql: 'code_fonction', triable: true, style: 'code' },
      { champ: 'libelle', titre: 'Libellé', sql: 'libelle_fonction', triable: true, style: 'principal', majuscule: true },
    ],
    recherche: 'libelle_fonction',
    triDefaut: { champ: 'libelle', sens: 'asc' },
    // ck_fonction_libelle n'accepte que cinq libellés, tous déjà présents
    // (uq_fonction_libelle) : ni ajout ni renommage possibles.
    champs: [{ champ: 'libelle', libelle: 'Libellé', sql: 'libelle_fonction', type: 'texte', max: 50, modifiable: false, majuscule: true }],
    ajout: false,
    verrou:
      "Le schéma n'autorise que cinq fonctions, toutes présentes : on ne peut ni en ajouter ni les renommer. Seul l'état actif se modifie.",
    code: { genere: false },
    usage: { table: 'PERSONNEL', colonne: 'code_fonction' },
    phraseUsage: (n) =>
      n
        ? `${n} ${pluriel(n, 'membre du personnel occupe', 'membres du personnel occupent')} cette fonction.`
        : "Aucun membre du personnel n'occupe cette fonction.",
    saisie: "Proposée à la création d'un compte du personnel",
  },

  // -------------------------------------------------------------------
  specialites: {
    titre: 'Spécialités',
    nom: { un: 'spécialité', le: 'la spécialité', ce: 'cette spécialité', feminin: true },
    table: 'SPECIALITE',
    cle: 'code_specialite',
    actif: 'actif_specialite',
    colonnes: [
      { champ: 'code', titre: 'Code', sql: 'code_specialite', triable: true, style: 'code' },
      { champ: 'libelle', titre: 'Libellé', sql: 'libelle_specialite', triable: true, style: 'principal' },
    ],
    recherche: 'libelle_specialite',
    triDefaut: { champ: 'libelle', sens: 'asc' },
    champs: [{ champ: 'libelle', libelle: 'Libellé', sql: 'libelle_specialite', type: 'texte', max: 80, placeholder: 'Ex. : Neurologie' }],
    ajout: true,
    // Code mnémonique comme dans le jeu d'essai (CARD, PNEU…).
    code: { genere: true, max: 10, base: (v) => lettres(v.libelle) },
    uniques: { uq_specialite_libelle: ['libelle', 'Cette spécialité existe déjà.'] },
    usage: { table: 'PERSONNEL', colonne: 'code_specialite' },
    phraseUsage: (n) =>
      n
        ? `${n} ${pluriel(n, 'membre du personnel exerce', 'membres du personnel exercent')} cette spécialité.`
        : "Aucun membre du personnel n'exerce cette spécialité.",
    saisie: 'Proposée à la prise de rendez-vous',
  },

  // -------------------------------------------------------------------
  medicaments: {
    titre: 'Médicaments',
    nom: { un: 'médicament', le: 'le médicament', ce: 'ce médicament', feminin: false },
    table: 'MEDICAMENT',
    cle: 'code_medicament',
    actif: 'actif_medicament',
    colonnes: [
      { champ: 'code', titre: 'Code', sql: 'code_medicament', triable: true, style: 'code' },
      {
        champ: 'libelle',
        titre: 'Libellé',
        sql: "denomination_medicament || ' ' || dosage_unitaire",
        triable: true,
        style: 'principal',
      },
      { champ: 'forme', titre: 'Forme', sql: 'forme_galenique', triable: true, majuscule: true },
    ],
    recherche: "denomination_medicament || ' ' || dosage_unitaire",
    triDefaut: { champ: 'libelle', sens: 'asc' },
    champs: [
      { champ: 'denomination', libelle: 'Dénomination', sql: 'denomination_medicament', type: 'texte', max: 120, placeholder: 'Ex. : Paracétamol' },
      { champ: 'dosage', libelle: 'Dosage', sql: 'dosage_unitaire', type: 'texte', max: 30, placeholder: 'Ex. : 500 mg' },
      {
        champ: 'forme',
        libelle: 'Forme',
        sql: 'forme_galenique',
        type: 'choix',
        // ck_medicament_forme : ces cinq valeurs seulement.
        options: ['comprimé', 'gélule', 'sirop', 'injectable', 'pommade'],
        majuscule: true,
      },
    ],
    ajout: true,
    // Comme le jeu d'essai : quatre lettres puis les chiffres du dosage (PARA500).
    code: { genere: true, max: 15, base: (v) => lettres(v.denomination) + chiffres(v.dosage).slice(0, 6) },
    usage: { table: 'LIGNE_PRESCRIPTION', colonne: 'code_medicament', compter: 'DISTINCT num_prescription' },
    phraseUsage: (n) =>
      n ? `Ce médicament figure sur ${n} ${pluriel(n, 'ordonnance', 'ordonnances')}.` : "Ce médicament ne figure encore sur aucune ordonnance.",
    saisie: 'Proposé à la prescription',
  },

  // -------------------------------------------------------------------
  villes: {
    titre: 'Villes',
    nom: { un: 'commune', le: 'la commune', ce: 'cette commune', feminin: true },
    table: 'VILLE',
    // Le code INSEE est la clé. Le code postal n'identifie rien (plusieurs
    // communes le partagent) : il n'est qu'une colonne affichée.
    cle: 'code_insee',
    actif: 'actif_ville',
    colonnes: [
      { champ: 'code', titre: 'Code INSEE', sql: 'code_insee', triable: true, style: 'code' },
      { champ: 'libelle', titre: 'Commune', sql: 'nom_ville', triable: true, style: 'principal' },
      { champ: 'codePostal', titre: 'Code postal', sql: 'code_postal', triable: true, style: 'code' },
    ],
    recherche: 'nom_ville',
    triDefaut: { champ: 'libelle', sens: 'asc' },
    champs: [
      { champ: 'libelle', libelle: 'Commune', sql: 'nom_ville', type: 'texte', max: 100, placeholder: 'Ex. : Montreuil' },
      {
        champ: 'codePostal',
        libelle: 'Code postal',
        sql: 'code_postal',
        type: 'texte',
        max: 5,
        motif: /^\d{5}$/,
        messageMotif: 'Cinq chiffres.',
        placeholder: 'Ex. : 93100',
        inputMode: 'numeric',
      },
    ],
    ajout: true,
    // Code officiel : saisi à la création, jamais généré, jamais modifié.
    code: {
      genere: false,
      saisi: true,
      libelle: 'Code INSEE',
      motif: /^(\d{5}|2[AB]\d{3})$/,
      messageMotif: 'Cinq caractères : chiffres, ou 2A / 2B pour la Corse.',
      aide: "Code officiel de la commune, à recopier de l'INSEE. Non modifiable ensuite.",
    },
    uniques: { pk_ville: ['code', 'Une commune porte déjà ce code INSEE.'] },
    usage: { table: 'PATIENT', colonne: 'code_insee' },
    phraseUsage: (n) =>
      n ? `${n} ${pluriel(n, 'patient habite', 'patients habitent')} cette commune.` : "Aucun patient n'habite cette commune.",
    saisie: "Proposée à la saisie d'une adresse",
  },
};

/** Première lettre en capitale (« comprimé » → « Comprimé »). */
export function majuscule(t) {
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/**
 * Valide les valeurs d'un formulaire : mêmes règles dans le navigateur et
 * sur le serveur. Renvoie { valeurs nettoyées, erreurs par champ }.
 */
export function validerEntree(cfg, brut, { creation }) {
  const valeurs = {};
  const erreurs = {};
  if (creation && cfg.code.saisi) {
    const code = String(brut?.code ?? '').trim().toUpperCase();
    if (!code) erreurs.code = `Indiquez le ${cfg.code.libelle.toLowerCase()}.`;
    else if (!cfg.code.motif.test(code)) erreurs.code = cfg.code.messageMotif;
    valeurs.code = code;
  }
  for (const c of cfg.champs) {
    if (c.modifiable === false) continue;
    const v = String(brut?.[c.champ] ?? '').trim().replace(/\s+/g, ' ');
    if (!v) erreurs[c.champ] = c.type === 'choix' ? 'Choisissez une valeur.' : 'Ce champ est obligatoire.';
    else if (c.type === 'choix' && !c.options.includes(v)) erreurs[c.champ] = 'Choisissez une valeur de la liste.';
    else if (v.length > c.max) erreurs[c.champ] = `${c.max} caractères au plus.`;
    else if (c.motif && !c.motif.test(v)) erreurs[c.champ] = c.messageMotif;
    valeurs[c.champ] = v;
  }
  if (creation && cfg.code.genere && !erreurs.code) {
    // Le code se déduit des champs : il faut de quoi le former.
    const base = cfg.code.base(valeurs);
    if (!base && !Object.keys(erreurs).length) erreurs[cfg.champs[0].champ] = 'Le libellé doit contenir des lettres.';
  }
  return { valeurs, erreurs };
}
