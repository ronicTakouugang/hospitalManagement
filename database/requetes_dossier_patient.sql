-- =====================================================================
-- Requêtes des écrans « Dossier patient », « Fiche patient »,
-- « Ordonnance » et de la barre d'en-tête (recherche).
--
-- Ce sont exactement les requêtes de server/src/routes/patients.js.
-- Paramètres : $1, $2... (jamais de valeur concaténée dans le texte SQL).
--   $1 = numéro de dossier du patient
--   $2 = jour affiché (AAAA-MM-JJ), date du serveur d'application
-- Aucune durée ni aucun âge n'est stocké : tout est calculé ici ou à
-- l'affichage à partir des dates.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. En-tête d'identité : PATIENT + VILLE par code_insee
--    L'âge est calculé à l'affichage depuis date_naissance.
--    « patient depuis » vient de date_creation_dossier.
-- ---------------------------------------------------------------------
SELECT p.num_dossier               AS dossier,
       p.nom_patient               AS nom,
       p.prenom_patient            AS prenom,
       p.date_naissance            AS "dateNaissance",
       p.sexe,
       p.num_secu                  AS "numSecu",
       p.numero_voie               AS "numeroVoie",
       p.libelle_voie              AS "libelleVoie",
       p.telephone_patient         AS telephone,
       p.email_patient             AS email,
       p.date_creation_dossier     AS "dateCreation",
       p.nom_contact_urgence       AS "contactUrgence",
       p.telephone_contact_urgence AS "telephoneUrgence",
       p.compte_actif              AS "compteActif",
       v.nom_ville                 AS ville,
       v.code_postal               AS "codePostal",
       v.code_insee                AS "codeInsee"
  FROM PATIENT p
  JOIN VILLE v ON v.code_insee = p.code_insee
 WHERE p.num_dossier = $1;


-- ---------------------------------------------------------------------
-- 2. Séjour en cours : HOSPITALISATION sans date de sortie, avec son
--    unité et son lit (LEFT JOIN : un patient admis peut attendre un lit).
--    La durée (jours depuis date_entree) est calculée à l'affichage.
-- ---------------------------------------------------------------------
SELECT h.num_hospitalisation AS sejour,
       h.date_entree         AS "dateEntree",
       h.motif_admission     AS motif,
       h.code_unite          AS "codeUnite",
       u.libelle_unite       AS unite,
       h.num_lit             AS lit,
       l.num_chambre         AS chambre
  FROM HOSPITALISATION h
  LEFT JOIN UNITE u ON u.code_unite = h.code_unite
  LEFT JOIN LIT l   ON l.code_unite = h.code_unite AND l.num_lit = h.num_lit
 WHERE h.num_dossier = $1
   AND h.date_sortie IS NULL
 ORDER BY h.date_entree DESC
 LIMIT 1;

-- 2 bis. Repère de la barre de durée. Le schéma n'a pas de date de sortie
--        prévue : on compare à la durée moyenne des séjours terminés de la
--        même unité. $1 = code de l'unité du séjour.
SELECT ROUND(AVG(date_sortie - date_entree), 1) AS "dureeMoyenne"
  FROM HOSPITALISATION
 WHERE code_unite = $1
   AND date_sortie IS NOT NULL;

-- 2 ter. Pas de séjour en cours : le dernier séjour terminé, avec son
--        mode de sortie (la carte n'est jamais vide).
SELECT h.num_hospitalisation AS sejour,
       h.date_entree         AS "dateEntree",
       h.date_sortie         AS "dateSortie",
       h.mode_sortie         AS "modeSortie",
       h.motif_admission     AS motif,
       u.libelle_unite       AS unite,
       h.num_lit             AS lit
  FROM HOSPITALISATION h
  LEFT JOIN UNITE u ON u.code_unite = h.code_unite
 WHERE h.num_dossier = $1
   AND h.date_sortie IS NOT NULL
 ORDER BY h.date_sortie DESC
 LIMIT 1;


-- ---------------------------------------------------------------------
-- 3. Traitement en cours : lignes des prescriptions rattachées au séjour
--    en cours ($3 = num_hospitalisation). Une ligne dont le traitement est
--    terminé (date_prescription + duree_traitement <= jour) est écartée.
--    « jour N sur D » : N = $2 - date_prescription + 1, D = duree_traitement.
-- ---------------------------------------------------------------------
SELECT pr.num_prescription          AS prescription,
       pr.date_prescription         AS date,
       pe.prenom_personnel          AS "prenomMedecin",
       pe.nom_personnel             AS "nomMedecin",
       m.denomination_medicament    AS denomination,
       m.dosage_unitaire            AS dosage,
       lp.posologie,
       lp.duree_traitement          AS duree,
       ($2::date - pr.date_prescription) AS ecoules
  FROM PRESCRIPTION pr
  JOIN PERSONNEL pe         ON pe.matricule = pr.matricule
  JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
  JOIN MEDICAMENT m         ON m.code_medicament = lp.code_medicament
 WHERE pr.num_hospitalisation = $3
   AND pr.date_prescription <= $2::date
   AND pr.date_prescription + lp.duree_traitement > $2::date
 ORDER BY pr.date_prescription DESC, m.denomination_medicament;

-- 3 bis. Sans séjour en cours : les traitements encore actifs prescrits
--        après une consultation (PRESCRIPTION.num_rdv), pour ce patient.
SELECT pr.num_prescription          AS prescription,
       pr.date_prescription         AS date,
       pe.prenom_personnel          AS "prenomMedecin",
       pe.nom_personnel             AS "nomMedecin",
       m.denomination_medicament    AS denomination,
       m.dosage_unitaire            AS dosage,
       lp.posologie,
       lp.duree_traitement          AS duree,
       ($2::date - pr.date_prescription) AS ecoules
  FROM PRESCRIPTION pr
  JOIN RENDEZ_VOUS r         ON r.num_rdv = pr.num_rdv
  JOIN PERSONNEL pe          ON pe.matricule = pr.matricule
  JOIN LIGNE_PRESCRIPTION lp ON lp.num_prescription = pr.num_prescription
  JOIN MEDICAMENT m          ON m.code_medicament = lp.code_medicament
 WHERE r.num_dossier = $1
   AND pr.date_prescription <= $2::date
   AND pr.date_prescription + lp.duree_traitement > $2::date
 ORDER BY pr.date_prescription DESC, m.denomination_medicament;


-- ---------------------------------------------------------------------
-- 4. Prochain rendez-vous : planifié, à venir (aujourd'hui compris si
--    l'heure n'est pas passée), le plus proche.
-- ---------------------------------------------------------------------
SELECT r.num_rdv           AS id,
       r.date_rdv          AS date,
       r.heure_rdv         AS heure,
       r.motif_rdv         AS motif,
       pe.prenom_personnel AS "prenomMedecin",
       pe.nom_personnel    AS "nomMedecin"
  FROM RENDEZ_VOUS r
  JOIN PERSONNEL pe ON pe.matricule = r.matricule
 WHERE r.num_dossier = $1
   AND r.statut_rdv = 'planifié'
   AND (r.date_rdv > $2::date OR (r.date_rdv = $2::date AND r.heure_rdv >= LOCALTIME))
 ORDER BY r.date_rdv, r.heure_rdv
 LIMIT 1;


-- ---------------------------------------------------------------------
-- 5. Équipe en charge. Le schéma ne relie aucun infirmier à un patient :
--    approximation assumée, sans table de liaison.
--    a) le médecin : auteur de la dernière prescription du séjour en cours,
--       sinon médecin du prochain rendez-vous, sinon du dernier rendez-vous ;
--    b) les infirmiers actifs de l'unité du séjour (PERSONNEL.code_unite) ;
--    c) le responsable de cette unité (UNITE.matricule_responsable).
-- ---------------------------------------------------------------------
-- a) $3 = num_hospitalisation du séjour en cours (NULL s'il n'y en a pas)
SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
       s.libelle_specialite AS specialite
  FROM PERSONNEL pe
  LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
 WHERE pe.matricule = COALESCE(
         (SELECT pr.matricule FROM PRESCRIPTION pr
           WHERE pr.num_hospitalisation = $3
           ORDER BY pr.date_prescription DESC LIMIT 1),
         (SELECT r.matricule FROM RENDEZ_VOUS r
           WHERE r.num_dossier = $1 AND r.statut_rdv = 'planifié' AND r.date_rdv >= $2::date
           ORDER BY r.date_rdv, r.heure_rdv LIMIT 1),
         (SELECT r.matricule FROM RENDEZ_VOUS r
           WHERE r.num_dossier = $1 AND r.statut_rdv = 'honoré'
           ORDER BY r.date_rdv DESC, r.heure_rdv DESC LIMIT 1));

-- b) et c) $1 = code de l'unité du séjour en cours
SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
       f.libelle_fonction AS fonction
  FROM PERSONNEL pe
  JOIN FONCTION f ON f.code_fonction = pe.code_fonction
 WHERE pe.compte_actif
   AND (   (pe.code_unite = $1 AND f.libelle_fonction = 'infirmier')
        OR pe.matricule = (SELECT matricule_responsable FROM UNITE WHERE code_unite = $1))
 ORDER BY f.libelle_fonction = 'infirmier' DESC, pe.nom_personnel;


-- ---------------------------------------------------------------------
-- 6. Parcours de soin : union de trois sources, du plus récent au plus
--    ancien. Le filtre par type (puces) se fait côté client.
-- ---------------------------------------------------------------------
SELECT 'rdv' AS type, r.num_rdv AS cle, r.date_rdv AS date, r.heure_rdv AS heure,
       r.statut_rdv AS statut, r.motif_rdv AS libelle,
       pe.prenom_personnel || ' ' || pe.nom_personnel AS medecin,
       NULL::date AS "dateFin", NULL AS "modeSortie", NULL AS unite, NULL AS lit, NULL AS medicaments
  FROM RENDEZ_VOUS r
  JOIN PERSONNEL pe ON pe.matricule = r.matricule
 WHERE r.num_dossier = $1 AND r.date_rdv <= $2::date
UNION ALL
SELECT 'sejour', h.num_hospitalisation, h.date_entree, NULL, NULL, h.motif_admission,
       NULL, h.date_sortie, h.mode_sortie, u.libelle_unite, h.num_lit, NULL
  FROM HOSPITALISATION h
  LEFT JOIN UNITE u ON u.code_unite = h.code_unite
 WHERE h.num_dossier = $1 AND h.date_entree <= $2::date
UNION ALL
SELECT 'ordonnance', pr.num_prescription, pr.date_prescription, NULL, NULL, NULL,
       pe.prenom_personnel || ' ' || pe.nom_personnel, NULL, NULL, NULL, NULL,
       (SELECT string_agg(m.denomination_medicament || ' ' || m.dosage_unitaire, ' · '
                          ORDER BY m.denomination_medicament)
          FROM LIGNE_PRESCRIPTION lp
          JOIN MEDICAMENT m ON m.code_medicament = lp.code_medicament
         WHERE lp.num_prescription = pr.num_prescription)
  FROM PRESCRIPTION pr
  JOIN PERSONNEL pe              ON pe.matricule = pr.matricule
  LEFT JOIN RENDEZ_VOUS r        ON r.num_rdv = pr.num_rdv
  LEFT JOIN HOSPITALISATION h    ON h.num_hospitalisation = pr.num_hospitalisation
 WHERE COALESCE(r.num_dossier, h.num_dossier) = $1 AND pr.date_prescription <= $2::date
 ORDER BY date DESC, heure DESC NULLS LAST, cle DESC;


-- ---------------------------------------------------------------------
-- 7. Dernière ordonnance : la ligne « ordonnance » la plus récente du
--    parcours (aucune requête de plus). Pour la vue imprimable :
--    $1 = num_prescription. Le dossier du patient passe par le rendez-vous
--    ou par le séjour (RG8 : l'un ou l'autre, jamais les deux).
-- ---------------------------------------------------------------------
SELECT pr.num_prescription          AS numero,
       pr.date_prescription         AS date,
       pr.observations_prescription AS observations,
       pe.prenom_personnel          AS "prenomMedecin",
       pe.nom_personnel             AS "nomMedecin",
       pe.telephone_pro             AS "telephoneMedecin",
       s.libelle_specialite         AS specialite,
       u.libelle_unite              AS unite,
       u.batiment, u.etage,
       u.telephone_unite            AS "telephoneUnite",
       pa.num_dossier               AS dossier,
       pa.prenom_patient            AS prenom,
       pa.nom_patient               AS nom,
       pa.date_naissance            AS "dateNaissance",
       pa.sexe
  FROM PRESCRIPTION pr
  JOIN PERSONNEL pe           ON pe.matricule = pr.matricule
  LEFT JOIN SPECIALITE s      ON s.code_specialite = pe.code_specialite
  LEFT JOIN UNITE u           ON u.code_unite = pe.code_unite
  LEFT JOIN RENDEZ_VOUS r     ON r.num_rdv = pr.num_rdv
  LEFT JOIN HOSPITALISATION h ON h.num_hospitalisation = pr.num_hospitalisation
  JOIN PATIENT pa             ON pa.num_dossier = COALESCE(r.num_dossier, h.num_dossier)
 WHERE pr.num_prescription = $1;

SELECT m.denomination_medicament AS denomination,
       m.dosage_unitaire         AS dosage,
       m.forme_galenique         AS forme,
       lp.posologie,
       lp.duree_traitement       AS duree,
       lp.quantite_prescrite     AS quantite
  FROM LIGNE_PRESCRIPTION lp
  JOIN MEDICAMENT m ON m.code_medicament = lp.code_medicament
 WHERE lp.num_prescription = $1
 ORDER BY m.denomination_medicament;


-- ---------------------------------------------------------------------
-- 8. Autocomplétion de la commune (route publique : sert aussi à
--    l'inscription). À partir de deux caractères, sur le nom (accents
--    ignorés) ou le code postal. Le département est déduit du code INSEE
--    côté serveur : VILLE n'a pas de colonne département.
-- ---------------------------------------------------------------------
SELECT code_insee AS code, nom_ville AS nom, code_postal AS "codePostal"
  FROM VILLE
 WHERE translate(lower(nom_ville), 'àâäéèêëîïôöùûüç-''', 'aaaeeeeiioouuuc  ')
       LIKE translate(lower($1), 'àâäéèêëîïôöùûüç-''', 'aaaeeeeiioouuuc  ') || '%'
    OR code_postal LIKE $1 || '%'
 ORDER BY nom_ville, code_postal
 LIMIT 8;


-- ---------------------------------------------------------------------
-- 9. Recherche de la barre d'en-tête. $1 = texte saisi, échappé
--    (% et _ neutralisés). Patients pour les rôles de soin...
-- ---------------------------------------------------------------------
SELECT num_dossier AS id, prenom_patient AS prenom, nom_patient AS nom,
       date_naissance AS "dateNaissance"
  FROM PATIENT
 WHERE prenom_patient || ' ' || nom_patient ILIKE '%' || $1 || '%'
    OR nom_patient || ' ' || prenom_patient ILIKE '%' || $1 || '%'
    OR num_dossier ILIKE $1 || '%'
 ORDER BY nom_patient, prenom_patient
 LIMIT 8;

-- ... et le personnel pour l'administrateur.
SELECT pe.matricule AS id, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
       f.libelle_fonction AS fonction
  FROM PERSONNEL pe
  JOIN FONCTION f ON f.code_fonction = pe.code_fonction
 WHERE pe.prenom_personnel || ' ' || pe.nom_personnel ILIKE '%' || $1 || '%'
    OR pe.nom_personnel || ' ' || pe.prenom_personnel ILIKE '%' || $1 || '%'
    OR pe.matricule ILIKE $1 || '%'
 ORDER BY pe.nom_personnel, pe.prenom_personnel
 LIMIT 8;


-- ---------------------------------------------------------------------
-- 10. Fiche patient : numéro de dossier attribué à l'enregistrement.
--     Dans une transaction qui verrouille PATIENT en écriture, pour que
--     deux créations simultanées n'obtiennent pas le même numéro.
-- ---------------------------------------------------------------------
-- LOCK TABLE PATIENT IN SHARE ROW EXCLUSIVE MODE;
SELECT 'PAT' || LPAD((COALESCE(MAX(SUBSTRING(num_dossier FROM 4)::int), 0) + 1)::text, 4, '0') AS dossier
  FROM PATIENT
 WHERE num_dossier ~ '^PAT[0-9]+$';
