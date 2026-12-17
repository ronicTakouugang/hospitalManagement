import { Router } from 'express';
import { requete, premiereLigne } from '../db.js';
import { exigerRole, TOUS_LES_ROLES } from '../auth.js';
import { FUSEAU } from '../config.js';

const routeur = Router();

/** Date du jour à Paris, au format AAAA-MM-JJ. */
function aujourdhui() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU }).format(new Date());
}

/**
 * Lits d'une unité. Un lit est « occupé » s'il porte une hospitalisation
 * sans date de sortie ; un lit hors service est compté à part.
 */
async function statsLits(codeUnite) {
  const occupe = `EXISTS (SELECT 1 FROM HOSPITALISATION h
                           WHERE h.code_unite = l.code_unite
                             AND h.num_lit = l.num_lit
                             AND h.date_sortie IS NULL)`;
  return premiereLigne(
    `SELECT COUNT(*) AS total,
            COUNT(*) FILTER (WHERE l.lit_hors_service)                  AS "horsService",
            COUNT(*) FILTER (WHERE NOT l.lit_hors_service AND ${occupe})     AS occupes,
            COUNT(*) FILTER (WHERE NOT l.lit_hors_service AND NOT ${occupe}) AS libres
       FROM LIT l
      WHERE l.code_unite = $1`,
    [codeUnite],
  );
}

// ---------------------------------------------------------------------
// Un bloc de données par rôle
// ---------------------------------------------------------------------

const blocs = {
  async 'médecin'(u, jour) {
    const rendezVous = await requete(
      `SELECT r.num_rdv          AS id,
              r.heure_rdv        AS heure,
              r.duree_rdv        AS duree,
              r.motif_rdv        AS motif,
              r.statut_rdv       AS statut,
              pa.prenom_patient  AS "prenomPatient",
              pa.nom_patient     AS "nomPatient",
              pa.date_naissance  AS "dateNaissance"
         FROM RENDEZ_VOUS r
         JOIN PATIENT pa ON pa.num_dossier = r.num_dossier
        WHERE r.matricule = $1
          AND r.date_rdv = $2
        ORDER BY r.heure_rdv`,
      [u.identifiant, jour],
    );
    return { rendezVous };
  },

  async infirmier(u, jour) {
    if (!u.codeUnite) return { unite: null };

    const unite = await premiereLigne(
      'SELECT libelle_unite AS libelle FROM UNITE WHERE code_unite = $1',
      [u.codeUnite],
    );
    const lits = await statsLits(u.codeUnite);

    // Pas de statut sur PRESCRIPTION : une prescription est « en cours » si
    // elle porte sur un séjour non terminé de l'unité et qu'au moins une de
    // ses lignes n'a pas atteint la fin de son traitement (durée en jours).
    const { nb } = await premiereLigne(
      `SELECT COUNT(DISTINCT pr.num_prescription) AS nb
         FROM PRESCRIPTION pr
         JOIN HOSPITALISATION h     ON h.num_hospitalisation = pr.num_hospitalisation
         JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
        WHERE h.code_unite = $1
          AND h.date_sortie IS NULL
          AND pr.date_prescription + lp.duree_traitement::int > $2::date`,
      [u.codeUnite, jour],
    );

    return { unite: unite?.libelle ?? null, lits, prescriptionsEnCours: nb };
  },

  async 'secrétaire médicale'(u, jour) {
    const rendezVous = await requete(
      `SELECT r.num_rdv             AS id,
              r.heure_rdv           AS heure,
              r.motif_rdv           AS motif,
              r.statut_rdv          AS statut,
              pa.prenom_patient     AS "prenomPatient",
              pa.nom_patient        AS "nomPatient",
              pe.prenom_personnel   AS "prenomMedecin",
              pe.nom_personnel      AS "nomMedecin"
         FROM RENDEZ_VOUS r
         JOIN PATIENT pa   ON pa.num_dossier = r.num_dossier
         JOIN PERSONNEL pe ON pe.matricule = r.matricule
        WHERE r.date_rdv = $1
        ORDER BY r.heure_rdv, pe.nom_personnel`,
      [jour],
    );

    const enAttenteDeLit = await requete(
      `SELECT h.num_hospitalisation AS id,
              h.date_entree         AS "dateEntree",
              h.motif_admission     AS motif,
              pa.prenom_patient     AS "prenomPatient",
              pa.nom_patient        AS "nomPatient",
              pa.date_naissance     AS "dateNaissance"
         FROM HOSPITALISATION h
         JOIN PATIENT pa ON pa.num_dossier = h.num_dossier
        WHERE h.code_unite IS NULL
          AND h.date_sortie IS NULL
        ORDER BY h.date_entree`,
    );

    return { rendezVous, enAttenteDeLit };
  },

  async "responsable d'unité"(u) {
    const unite = await premiereLigne(
      `SELECT code_unite AS code, libelle_unite AS libelle, batiment, etage
         FROM UNITE
        WHERE matricule_responsable = $1`,
      [u.identifiant],
    );
    if (!unite) return { unite: null };

    const lits = await statsLits(unite.code);
    return {
      unite: { libelle: unite.libelle, batiment: unite.batiment, etage: unite.etage },
      lits,
    };
  },

  async administrateur() {
    const compteurs = await premiereLigne(
      `SELECT (SELECT COUNT(*) FROM PERSONNEL) AS personnel,
              (SELECT COUNT(*) FROM UNITE)     AS unites,
              (SELECT COUNT(*) FROM LIT)       AS lits,
              (SELECT COUNT(*) FROM PATIENT)   AS patients`,
    );
    return { compteurs };
  },

  async patient(u, jour) {
    const rendezVous = await requete(
      `SELECT r.num_rdv              AS id,
              r.date_rdv             AS date,
              r.heure_rdv            AS heure,
              r.motif_rdv            AS motif,
              r.statut_rdv           AS statut,
              pe.prenom_personnel    AS "prenomMedecin",
              pe.nom_personnel       AS "nomMedecin",
              s.libelle_specialite   AS specialite
         FROM RENDEZ_VOUS r
         JOIN PERSONNEL pe      ON pe.matricule = r.matricule
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
        WHERE r.num_dossier = $1
          AND r.date_rdv >= $2
          AND r.statut_rdv = 'planifié'
        ORDER BY r.date_rdv, r.heure_rdv`,
      [u.identifiant, jour],
    );
    return { rendezVous };
  },
};

routeur.get('/', exigerRole(...TOUS_LES_ROLES), async (req, res, next) => {
  try {
    const u = req.session.utilisateur;
    const jour = aujourdhui();
    const donnees = await blocs[u.role](u, jour);
    res.json({ role: u.role, jour, ...donnees });
  } catch (err) {
    next(err);
  }
});

export default routeur;
