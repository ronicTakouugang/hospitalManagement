import { Router } from 'express';
import { requete, premiereLigne } from '../db.js';
import { exigerRole, TOUS_LES_ROLES } from '../auth.js';
import { FUSEAU } from '../config.js';

const routeur = Router();

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export function aujourdhui() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU }).format(new Date());
}

/** Jour demandé en paramètre (?jour=AAAA-MM-JJ), sinon aujourd'hui. */
function jourDemande(req) {
  const j = String(req.query.jour ?? '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(j) && !Number.isNaN(Date.parse(j))) return j;
  return aujourdhui();
}

// ---------------------------------------------------------------------
// Requêtes partagées
// ---------------------------------------------------------------------

/**
 * Lits d'une unité avec, pour chaque lit occupé, le séjour en cours.
 * Un lit est « occupé » s'il porte une hospitalisation sans date de sortie.
 */
function litsUnite(codeUnite) {
  return requete(
    `SELECT l.num_lit            AS lit,
            l.num_chambre        AS chambre,
            l.type_lit           AS type,
            l.lit_hors_service   AS "horsService",
            h.num_hospitalisation AS sejour,
            h.date_entree        AS "dateEntree",
            h.motif_admission    AS motif,
            p.num_dossier        AS dossier,
            p.prenom_patient     AS prenom,
            p.nom_patient        AS nom,
            p.sexe,
            p.date_naissance     AS "dateNaissance",
            (SELECT 'Dr ' || pe.prenom_personnel || ' ' || pe.nom_personnel
               FROM PRESCRIPTION pr
               JOIN PERSONNEL pe ON pe.matricule = pr.matricule
              WHERE pr.num_hospitalisation = h.num_hospitalisation
              ORDER BY pr.date_prescription DESC
              LIMIT 1)           AS medecin
       FROM LIT l
       LEFT JOIN HOSPITALISATION h
              ON h.code_unite = l.code_unite
             AND h.num_lit = l.num_lit
             AND h.date_sortie IS NULL
       LEFT JOIN PATIENT p ON p.num_dossier = h.num_dossier
      WHERE l.code_unite = $1
      ORDER BY l.num_chambre, l.num_lit`,
    [codeUnite],
  );
}

function infosUnite(codeUnite) {
  return premiereLigne(
    `SELECT code_unite AS code, libelle_unite AS libelle, batiment, etage,
            telephone_unite AS telephone
       FROM UNITE WHERE code_unite = $1`,
    [codeUnite],
  );
}

/** Hospitalisations en cours sans lit affecté, toutes unités. */
function enAttenteDeLit() {
  return requete(
    `SELECT h.num_hospitalisation AS sejour,
            h.date_entree         AS "dateEntree",
            h.motif_admission     AS motif,
            p.num_dossier         AS dossier,
            p.prenom_patient      AS prenom,
            p.nom_patient         AS nom,
            p.sexe,
            p.date_naissance      AS "dateNaissance"
       FROM HOSPITALISATION h
       JOIN PATIENT p ON p.num_dossier = h.num_dossier
      WHERE h.code_unite IS NULL
        AND h.date_sortie IS NULL
      ORDER BY h.date_entree, p.nom_patient`,
  );
}

/**
 * Occupation d'une unité pour chaque jour ouvré de la semaine de $2 :
 * un lit compte comme occupé le jour J si un séjour le couvre ce jour-là.
 */
function occupationSemaine(codeUnite, jour) {
  return requete(
    `SELECT j::date AS jour,
            (SELECT COUNT(*) FROM HOSPITALISATION h
              WHERE h.code_unite = $1
                AND h.date_entree <= j::date
                AND (h.date_sortie IS NULL OR h.date_sortie > j::date)) AS occupes,
            (SELECT COUNT(*) FROM LIT l
              WHERE l.code_unite = $1 AND NOT l.lit_hors_service)      AS "litsEnService"
       FROM generate_series(date_trunc('week', $2::date),
                            date_trunc('week', $2::date) + interval '4 days',
                            interval '1 day') AS j
      ORDER BY j`,
    [codeUnite, jour],
  );
}

// ---------------------------------------------------------------------
// Un bloc de données par rôle
// ---------------------------------------------------------------------

const blocs = {
  async 'médecin'(u, jour) {
    const rendezVous = await requete(
      `SELECT r.num_rdv         AS id,
              r.heure_rdv       AS heure,
              r.duree_rdv       AS duree,
              r.motif_rdv       AS motif,
              r.statut_rdv      AS statut,
              p.num_dossier     AS dossier,
              p.prenom_patient  AS prenom,
              p.nom_patient     AS nom
         FROM RENDEZ_VOUS r
         JOIN PATIENT p ON p.num_dossier = r.num_dossier
        WHERE r.matricule = $1
          AND r.date_rdv = $2
        ORDER BY r.heure_rdv`,
      [u.identifiant, jour],
    );

    // Patients suivis : un rendez-vous avec ce médecin ou une prescription
    // signée par lui pendant un séjour.
    const patients = await requete(
      `WITH lies AS (
         SELECT num_dossier FROM RENDEZ_VOUS WHERE matricule = $1
         UNION
         SELECT h.num_dossier
           FROM PRESCRIPTION pr
           JOIN HOSPITALISATION h ON h.num_hospitalisation = pr.num_hospitalisation
          WHERE pr.matricule = $1
       )
       SELECT p.num_dossier        AS dossier,
              p.prenom_patient     AS prenom,
              p.nom_patient        AS nom,
              p.sexe,
              p.date_naissance     AS "dateNaissance",
              p.telephone_patient  AS telephone,
              p.email_patient      AS email,
              v.nom_ville          AS ville,
              v.code_postal        AS "codePostal",
              hc.num_hospitalisation AS sejour,
              hc.num_lit           AS lit,
              hc.motif_admission   AS "motifSejour",
              (SELECT r.motif_rdv FROM RENDEZ_VOUS r
                WHERE r.num_dossier = p.num_dossier AND r.matricule = $1
                ORDER BY (r.date_rdv = $2) DESC, r.date_rdv DESC, r.heure_rdv DESC
                LIMIT 1)           AS "motifRdv",
              EXISTS (SELECT 1 FROM RENDEZ_VOUS r
                       WHERE r.num_dossier = p.num_dossier AND r.matricule = $1
                         AND r.date_rdv = $2 AND r.statut_rdv <> 'annulé') AS "rdvDuJour"
         FROM lies
         JOIN PATIENT p ON p.num_dossier = lies.num_dossier
         JOIN VILLE v   ON v.code_insee = p.code_insee
         LEFT JOIN LATERAL (
              SELECT * FROM HOSPITALISATION h
               WHERE h.num_dossier = p.num_dossier AND h.date_sortie IS NULL
               ORDER BY h.date_entree DESC LIMIT 1) hc ON TRUE
        ORDER BY p.nom_patient, p.prenom_patient`,
      [u.identifiant, jour],
    );

    const semaine = await requete(
      `SELECT j::date AS jour,
              (SELECT COUNT(*) FROM RENDEZ_VOUS r
                WHERE r.matricule = $1 AND r.date_rdv = j::date
                  AND r.statut_rdv <> 'annulé') AS consultations
         FROM generate_series(date_trunc('week', $2::date),
                              date_trunc('week', $2::date) + interval '4 days',
                              interval '1 day') AS j
        ORDER BY j`,
      [u.identifiant, jour],
    );

    let unite = null;
    if (u.codeUnite) {
      const info = await infosUnite(u.codeUnite);
      const { nb } = await premiereLigne('SELECT COUNT(*) AS nb FROM LIT WHERE code_unite = $1', [u.codeUnite]);
      unite = { ...info, nbLits: nb, occupation: await occupationSemaine(u.codeUnite, jour) };
    }

    return { rendezVous, patients, semaine, unite };
  },

  async infirmier(u, jour) {
    if (!u.codeUnite) return { unite: null };
    const unite = await infosUnite(u.codeUnite);
    const lits = await litsUnite(u.codeUnite);

    const sorties = await requete(
      `SELECT p.prenom_patient AS prenom, p.nom_patient AS nom, h.num_lit AS lit, h.mode_sortie AS mode
         FROM HOSPITALISATION h
         JOIN PATIENT p ON p.num_dossier = h.num_dossier
        WHERE h.code_unite = $1 AND h.date_sortie = $2
        ORDER BY p.nom_patient`,
      [u.codeUnite, jour],
    );

    // Pas de statut sur PRESCRIPTION : une ligne est « en cours » si elle
    // porte sur un séjour non terminé de l'unité et que sa durée (en jours)
    // n'est pas écoulée.
    const traitements = await requete(
      `SELECT pr.num_prescription      AS prescription,
              m.code_medicament         AS medicament,
              m.denomination_medicament AS denomination,
              m.dosage_unitaire         AS dosage,
              lp.posologie,
              (pr.date_prescription + lp.duree_traitement::int - $2::date) AS "joursRestants",
              h.num_lit                 AS lit,
              p.prenom_patient          AS prenom,
              p.nom_patient             AS nom
         FROM PRESCRIPTION pr
         JOIN HOSPITALISATION h     ON h.num_hospitalisation = pr.num_hospitalisation
         JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
         JOIN MEDICAMENT m          ON m.code_medicament = lp.code_medicament
         JOIN PATIENT p             ON p.num_dossier = h.num_dossier
        WHERE h.code_unite = $1
          AND h.date_sortie IS NULL
          AND pr.date_prescription <= $2::date
          AND pr.date_prescription + lp.duree_traitement::int > $2::date
        ORDER BY h.num_lit, m.denomination_medicament`,
      [u.codeUnite, jour],
    );

    return { unite, lits, sorties, traitements };
  },

  async 'secrétaire médicale'(u, jour) {
    const medecins = await requete(
      `SELECT pe.matricule,
              pe.prenom_personnel   AS prenom,
              pe.nom_personnel      AS nom,
              pe.telephone_pro      AS telephone,
              pe.email_pro          AS email,
              s.libelle_specialite  AS specialite,
              un.libelle_unite      AS unite,
              un.batiment
         FROM PERSONNEL pe
         JOIN FONCTION f        ON f.code_fonction = pe.code_fonction
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
         LEFT JOIN UNITE un     ON un.code_unite = pe.code_unite
        WHERE f.libelle_fonction = 'médecin'
          AND pe.compte_actif
        ORDER BY pe.nom_personnel, pe.prenom_personnel`,
    );

    const rendezVous = await requete(
      `SELECT r.num_rdv        AS id,
              r.date_rdv       AS date,
              r.heure_rdv      AS heure,
              r.duree_rdv      AS duree,
              r.motif_rdv      AS motif,
              r.statut_rdv     AS statut,
              r.matricule,
              p.prenom_patient AS prenom,
              p.nom_patient    AS nom
         FROM RENDEZ_VOUS r
         JOIN PATIENT p ON p.num_dossier = r.num_dossier
        WHERE r.date_rdv BETWEEN date_trunc('week', $1::date)::date
                             AND date_trunc('week', $1::date)::date + 4
        ORDER BY r.date_rdv, r.heure_rdv`,
      [jour],
    );

    return { medecins, rendezVous, enAttenteDeLit: await enAttenteDeLit() };
  },

  async "responsable d'unité"(u, jour) {
    const unite = await premiereLigne(
      `SELECT code_unite AS code, libelle_unite AS libelle, batiment, etage
         FROM UNITE WHERE matricule_responsable = $1`,
      [u.identifiant],
    );
    if (!unite) return { unite: null };

    const lits = await litsUnite(unite.code);

    // Durée moyenne des séjours terminés de l'unité, calculée à la lecture.
    const { moyenne } = await premiereLigne(
      `SELECT AVG(date_sortie - date_entree)::float AS moyenne
         FROM HOSPITALISATION
        WHERE code_unite = $1 AND date_sortie IS NOT NULL`,
      [unite.code],
    );

    // Mouvements du jour : entrées dans l'unité, admissions sans lit, sorties.
    // Le schéma ne garde que des dates (pas d'heure de mouvement).
    const mouvements = await requete(
      `SELECT 'entree' AS type, p.prenom_patient AS prenom, p.nom_patient AS nom, h.num_lit AS lit
         FROM HOSPITALISATION h JOIN PATIENT p ON p.num_dossier = h.num_dossier
        WHERE h.code_unite = $1 AND h.date_entree = $2
       UNION ALL
       SELECT 'admission', p.prenom_patient, p.nom_patient, NULL
         FROM HOSPITALISATION h JOIN PATIENT p ON p.num_dossier = h.num_dossier
        WHERE h.code_unite IS NULL AND h.date_sortie IS NULL AND h.date_entree = $2
       UNION ALL
       SELECT 'sortie', p.prenom_patient, p.nom_patient, h.num_lit
         FROM HOSPITALISATION h JOIN PATIENT p ON p.num_dossier = h.num_dossier
        WHERE h.code_unite = $1 AND h.date_sortie = $2`,
      [unite.code, jour],
    );

    return {
      unite,
      lits,
      enAttenteDeLit: await enAttenteDeLit(),
      dureeMoyenne: moyenne,
      mouvements,
    };
  },

  async administrateur(u, jour) {
    const personnel = await requete(
      `SELECT pe.matricule,
              pe.prenom_personnel   AS prenom,
              pe.nom_personnel      AS nom,
              pe.date_embauche      AS "dateEmbauche",
              pe.email_pro          AS email,
              pe.compte_actif       AS actif,
              f.libelle_fonction    AS fonction,
              s.libelle_specialite  AS specialite,
              un.libelle_unite      AS unite
         FROM PERSONNEL pe
         JOIN FONCTION f        ON f.code_fonction = pe.code_fonction
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
         LEFT JOIN UNITE un     ON un.code_unite = pe.code_unite
        ORDER BY pe.nom_personnel, pe.prenom_personnel`,
    );

    const indicateurs = await premiereLigne(
      `SELECT (SELECT COUNT(*) FROM PATIENT) AS patients,
              (SELECT COUNT(*) FROM PATIENT
                WHERE date_creation_dossier >= date_trunc('week', $1::date)) AS "nouveauxPatients",
              (SELECT COUNT(*) FROM HOSPITALISATION
                WHERE num_lit IS NOT NULL AND date_sortie IS NULL) AS "litsOccupes",
              (SELECT COUNT(*) FROM LIT) AS lits,
              (SELECT COUNT(*) FROM RENDEZ_VOUS WHERE date_rdv = $1) AS "rdvDuJour",
              (SELECT COUNT(*) FROM RENDEZ_VOUS
                WHERE date_rdv = $1 AND statut_rdv = 'annulé') AS "rdvAnnules",
              (SELECT COUNT(*) FROM HOSPITALISATION
                WHERE code_unite IS NULL AND date_sortie IS NULL) AS "enAttente",
              (SELECT MIN(date_entree) FROM HOSPITALISATION
                WHERE code_unite IS NULL AND date_sortie IS NULL) AS "attentePlusAncienne"`,
      [jour],
    );

    const unites = await requete(
      `SELECT un.code_unite AS code, un.libelle_unite AS libelle, un.batiment, un.etage,
              pe.prenom_personnel AS "prenomResponsable",
              pe.nom_personnel    AS "nomResponsable",
              (SELECT COUNT(*) FROM LIT l WHERE l.code_unite = un.code_unite) AS lits,
              (SELECT COUNT(*) FROM HOSPITALISATION h
                WHERE h.code_unite = un.code_unite AND h.date_sortie IS NULL) AS occupes
         FROM UNITE un
         JOIN PERSONNEL pe ON pe.matricule = un.matricule_responsable
        ORDER BY un.libelle_unite`,
    );

    const referentiels = await premiereLigne(
      `SELECT (SELECT COUNT(*) FROM FONCTION)   AS fonctions,
              (SELECT COUNT(*) FROM SPECIALITE) AS specialites,
              (SELECT COUNT(*) FROM MEDICAMENT) AS medicaments,
              (SELECT COUNT(*) FROM VILLE)      AS villes`,
    );

    // Comptes : tout le personnel, et les patients qui ont donné une adresse.
    // Un patient sans mot de passe n'a jamais activé son compte.
    const comptes = await requete(
      `SELECT pe.email_pro AS identifiant,
              pe.prenom_personnel || ' ' || pe.nom_personnel AS titulaire,
              'personnel' AS genre,
              f.libelle_fonction AS fonction,
              CASE WHEN pe.compte_actif THEN 'actif' ELSE 'desactive' END AS etat
         FROM PERSONNEL pe JOIN FONCTION f ON f.code_fonction = pe.code_fonction
       UNION ALL
       SELECT email_patient,
              prenom_patient || ' ' || nom_patient,
              'patient', NULL,
              CASE WHEN compte_actif THEN 'actif'
                   WHEN mot_de_passe IS NULL THEN 'jamais'
                   ELSE 'desactive' END
         FROM PATIENT
        WHERE email_patient IS NOT NULL
        ORDER BY 2`,
    );

    return { personnel, indicateurs, unites, referentiels, comptes, moi: u.identifiant };
  },

  async patient(u, jour) {
    const profil = await premiereLigne(
      `SELECT p.num_dossier AS dossier, p.prenom_patient AS prenom, p.nom_patient AS nom,
              p.date_naissance AS "dateNaissance", p.telephone_patient AS telephone,
              v.nom_ville AS ville, p.nom_contact_urgence AS "contactUrgence"
         FROM PATIENT p JOIN VILLE v ON v.code_insee = p.code_insee
        WHERE p.num_dossier = $1`,
      [u.identifiant],
    );

    const rendezVous = await requete(
      `SELECT r.num_rdv            AS id,
              r.date_rdv           AS date,
              r.heure_rdv          AS heure,
              r.duree_rdv          AS duree,
              r.motif_rdv          AS motif,
              r.statut_rdv         AS statut,
              pe.prenom_personnel  AS "prenomMedecin",
              pe.nom_personnel     AS "nomMedecin",
              s.libelle_specialite AS specialite,
              un.libelle_unite     AS unite,
              un.batiment,
              un.etage,
              un.telephone_unite   AS "telephoneUnite"
         FROM RENDEZ_VOUS r
         JOIN PERSONNEL pe      ON pe.matricule = r.matricule
         LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
         LEFT JOIN UNITE un     ON un.code_unite = pe.code_unite
        WHERE r.num_dossier = $1
          AND r.date_rdv >= $2
          AND r.statut_rdv = 'planifié'
        ORDER BY r.date_rdv, r.heure_rdv`,
      [u.identifiant, jour],
    );

    // Prescriptions du patient, qu'elles suivent un rendez-vous ou un séjour.
    const lignes = await requete(
      `SELECT pr.num_prescription      AS prescription,
              pr.date_prescription      AS date,
              pe.prenom_personnel || ' ' || pe.nom_personnel AS medecin,
              m.denomination_medicament AS denomination,
              m.dosage_unitaire         AS dosage,
              lp.posologie,
              (pr.date_prescription + lp.duree_traitement::int - $2::date) AS "joursRestants"
         FROM PRESCRIPTION pr
         JOIN PERSONNEL pe          ON pe.matricule = pr.matricule
         JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
         JOIN MEDICAMENT m          ON m.code_medicament = lp.code_medicament
         LEFT JOIN RENDEZ_VOUS r     ON r.num_rdv = pr.num_rdv
         LEFT JOIN HOSPITALISATION h ON h.num_hospitalisation = pr.num_hospitalisation
        WHERE COALESCE(r.num_dossier, h.num_dossier) = $1
        ORDER BY pr.date_prescription DESC, m.denomination_medicament`,
      [u.identifiant, jour],
    );

    const consultations = await requete(
      `SELECT r.date_rdv AS date, r.motif_rdv AS motif, r.statut_rdv AS statut,
              pe.prenom_personnel || ' ' || pe.nom_personnel AS medecin
         FROM RENDEZ_VOUS r JOIN PERSONNEL pe ON pe.matricule = r.matricule
        WHERE r.num_dossier = $1 AND r.statut_rdv = 'honoré'`,
      [u.identifiant],
    );

    const sejours = await requete(
      `SELECT h.date_entree AS "dateEntree", h.date_sortie AS "dateSortie",
              h.mode_sortie AS "modeSortie", h.motif_admission AS motif,
              un.libelle_unite AS unite
         FROM HOSPITALISATION h LEFT JOIN UNITE un ON un.code_unite = h.code_unite
        WHERE h.num_dossier = $1`,
      [u.identifiant],
    );

    return { profil, rendezVous, lignes, consultations, sejours };
  },
};

routeur.get('/', exigerRole(...TOUS_LES_ROLES), async (req, res, next) => {
  try {
    const u = req.session.utilisateur;
    const jour = jourDemande(req);
    const donnees = await blocs[u.role](u, jour);
    res.json({ role: u.role, jour, aujourdhui: aujourdhui(), ...donnees });
  } catch (err) {
    next(err);
  }
});

export default routeur;
