-- =====================================================================
-- Rédaction d'une ordonnance : requêtes de l'écran et de l'enregistrement
-- Schéma de référence : schema_postgres.sql (non modifié).
-- Code : server/src/routes/ordonnances.js (lecture) et
-- server/src/ordonnance.js (transaction, testée par « npm run test:base »).
-- Les valeurs passent toujours en paramètres ($1, $2…).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Patient de l'en-tête et de l'aperçu
-- L'âge est calculé à l'affichage à partir de la date de naissance.
-- $1 : numéro de dossier
-- ---------------------------------------------------------------------
SELECT num_dossier, prenom_patient, nom_patient, date_naissance, sexe
  FROM PATIENT
 WHERE num_dossier = $1;


-- ---------------------------------------------------------------------
-- 2. Prescripteur (aperçu) : le médecin de la session, jamais un
-- matricule envoyé par le navigateur. Jointures externes : un médecin
-- sans unité ou sans spécialité reste affichable.
-- $1 : matricule de la session
-- ---------------------------------------------------------------------
SELECT pe.prenom_personnel, pe.nom_personnel, pe.telephone_pro,
       s.libelle_specialite,
       u.libelle_unite, u.batiment, u.etage, u.telephone_unite
  FROM PERSONNEL pe
  LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
  LEFT JOIN UNITE u      ON u.code_unite      = pe.code_unite
 WHERE pe.matricule = $1;


-- ---------------------------------------------------------------------
-- 3a. Contexte — séjour en cours
-- « En cours » = pas de date de sortie. Un séjour clôturé, même la
-- veille, n'est jamais proposé.
-- $1 : numéro de dossier
-- ---------------------------------------------------------------------
SELECT h.num_hospitalisation, h.date_entree, h.motif_admission,
       u.libelle_unite, h.num_lit
  FROM HOSPITALISATION h
  LEFT JOIN UNITE u ON u.code_unite = h.code_unite
 WHERE h.num_dossier = $1
   AND h.date_sortie IS NULL
 ORDER BY h.date_entree DESC;


-- ---------------------------------------------------------------------
-- 3b. Contexte — consultations honorées récentes
-- Seul le statut « honoré » : un rendez-vous annulé ou encore planifié
-- n'a pas eu lieu. « Récent » = 30 derniers jours (hypothèse, voir les
-- écarts). Les 5 plus récentes au plus.
-- $1 : numéro de dossier · $2 : date du jour (serveur) · $3 : 30
-- ---------------------------------------------------------------------
SELECT r.num_rdv, r.date_rdv, r.motif_rdv,
       pe.prenom_personnel, pe.nom_personnel
  FROM RENDEZ_VOUS r
  JOIN PERSONNEL pe ON pe.matricule = r.matricule
 WHERE r.num_dossier = $1
   AND r.statut_rdv  = 'honoré'
   AND r.date_rdv BETWEEN $2::date - $3::int AND $2::date
 ORDER BY r.date_rdv DESC, r.heure_rdv DESC
 LIMIT 5;


-- ---------------------------------------------------------------------
-- 4. Autocomplétion MEDICAMENT (dès 2 caractères)
-- Recherche insensible à la casse et aux accents (translate), sur la
-- dénomination + le dosage, ou par début de code. Les caractères % et _
-- saisis sont échappés côté serveur. Le code est ce qui est enregistré.
-- $1 : texte saisi
-- ---------------------------------------------------------------------
SELECT code_medicament, denomination_medicament, dosage_unitaire, forme_galenique
  FROM MEDICAMENT
 WHERE translate(lower(denomination_medicament || ' ' || dosage_unitaire),
                 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco')
       LIKE '%' || translate(lower($1), 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco') || '%'
    OR lower(code_medicament) LIKE lower($1) || '%'
 ORDER BY denomination_medicament, dosage_unitaire
 LIMIT 8;


-- =====================================================================
-- 5. Enregistrement : une seule transaction
-- Si une ligne échoue (médicament inconnu, doublon, valeur refusée),
-- ROLLBACK : ni la PRESCRIPTION ni aucune ligne ne restent en base.
-- =====================================================================
BEGIN;

-- 5.1 Le prescripteur est bien un médecin au compte actif — relu en
-- base, pas seulement dans la session. Aucune ligne → refus 403.
-- $1 : matricule de la session
SELECT 1
  FROM PERSONNEL p
  JOIN FONCTION f ON f.code_fonction = p.code_fonction
 WHERE p.matricule = $1
   AND f.libelle_fonction = 'médecin'
   AND p.compte_actif;

-- 5.2 Le contexte choisi appartient au patient et reste admissible.
-- FOR SHARE verrouille la ligne : personne ne clôture le séjour (ou ne
-- change le statut du rendez-vous) avant la fin. Aucune ligne → 409.
-- Séjour — $1 : num_hospitalisation · $2 : dossier
SELECT 1 FROM HOSPITALISATION
 WHERE num_hospitalisation = $1 AND num_dossier = $2 AND date_sortie IS NULL
   FOR SHARE;
-- Consultation — $1 : num_rdv · $2 : dossier · $3 : jour · $4 : 30
SELECT 1 FROM RENDEZ_VOUS
 WHERE num_rdv = $1 AND num_dossier = $2 AND statut_rdv = 'honoré'
   AND date_rdv BETWEEN $3::date - $4::int AND $3::date
   FOR SHARE;

-- 5.3 La PRESCRIPTION. Numéro suivant calculé dans la même requête
-- (PRE0001, PRE0002…). Si deux médecins visent le même numéro au même
-- instant, pk_prescription refuse le second et le serveur recommence
-- (3 essais). La date est celle du serveur ; exactement une des deux
-- clés num_rdv / num_hospitalisation est remplie (ck_prescription_exclusion).
-- $1 : jour · $2 : matricule session · $3 : num_rdv ou NULL · $4 : num_hospitalisation ou NULL
INSERT INTO PRESCRIPTION (num_prescription, date_prescription, observations_prescription,
                          matricule, num_rdv, num_hospitalisation)
SELECT 'PRE' || LPAD(n::text, GREATEST(4, length(n::text)), '0'), $1, NULL, $2, $3, $4
  FROM (SELECT COALESCE(MAX(SUBSTRING(num_prescription FROM 4)::int), 0) + 1 AS n
          FROM PRESCRIPTION
         WHERE num_prescription ~ '^PRE[0-9]+$') suivant
RETURNING num_prescription;

-- 5.4 Une requête par ligne complète. Filets de la base :
--   pk_ligne_prescription → même médicament deux fois (400)
--   fk_ligne_medicament   → code absent du référentiel (400)
--   ck_ligne_duree / ck_ligne_quantite → valeur ≤ 0 (400)
-- $1 : numéro · $2 : code médicament · $3 : posologie · $4 : durée · $5 : quantité
INSERT INTO LIGNE_PRESCRIPTION (num_prescription, code_medicament, posologie,
                                duree_traitement, quantite_prescrite)
VALUES ($1, $2, $3, $4, $5);

COMMIT;   -- ou ROLLBACK à la première erreur


-- ---------------------------------------------------------------------
-- 6. Vérification après échec (utilisée par les tests) : les deux
-- comptes doivent être identiques avant et après la tentative.
-- ---------------------------------------------------------------------
SELECT (SELECT COUNT(*) FROM PRESCRIPTION)       AS prescriptions,
       (SELECT COUNT(*) FROM LIGNE_PRESCRIPTION) AS lignes;


-- =====================================================================
-- Écarts entre la maquette et le schéma (signalés, schéma non modifié)
-- =====================================================================
-- 1. Pas de table ÉTABLISSEMENT ni d'adresse : l'en-tête de l'ordonnance
--    affiche MediCare + l'unité du médecin (bâtiment, étage, téléphone)
--    au lieu de « Centre hospitalier, 1 rue de l'Hôpital ».
-- 2. Pas de numéro RPPS du prescripteur, pourtant obligatoire sur une
--    vraie ordonnance.
-- 3. Pas de statut « consultation en cours » : le rendez-vous du jour
--    encore « planifié » n'est pas proposé. Il faut d'abord le passer à
--    « honoré ».
-- 4. « Récent » n'est pas défini par le schéma : fenêtre de 30 jours
--    retenue (RECENT_JOURS dans server/src/ordonnance.js).
-- 5. observations_prescription existe mais n'est pas dans la maquette :
--    enregistrée à NULL.
-- 6. La clé (num_prescription, code_medicament) interdit deux lignes du
--    même médicament (ex. deux posologies différentes) : l'écran retire
--    des suggestions les médicaments déjà choisis.
-- 7. duree_traitement et quantite_prescrite sont des SMALLINT : plafond
--    32767, contrôlé avant l'envoi. Pas d'unité de quantité (boîtes ou
--    unités ?) dans le schéma.
-- 8. Rien n'empêche deux séjours ouverts pour un même patient : s'il y en
--    a deux, les deux sont proposés.
