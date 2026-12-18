-- =====================================================================
-- Prise de rendez-vous : requêtes de chaque étape
-- Schéma de référence : gestion_hospitaliere.sql (non modifié).
-- Code : server/src/routes/rendezVous.js ; calcul des créneaux libres :
-- commun/creneaux.js (testé dans commun/creneaux.test.js, « npm test »).
-- Les valeurs passent toujours en paramètres ($1, $2…).
-- =====================================================================


-- ---------------------------------------------------------------------
-- Étape 1 — Spécialités proposées
-- Seules celles qui ont au moins un médecin au compte actif. La jointure
-- interne sur PERSONNEL écarte d'office les spécialités sans médecin ;
-- le filtre sur FONCTION écarte une spécialité qui ne serait portée que
-- par un autre métier.
-- ---------------------------------------------------------------------
SELECT s.code_specialite      AS code,
       s.libelle_specialite   AS libelle,
       COUNT(*)               AS medecins          -- affiché : « 2 médecins »
  FROM SPECIALITE s
  JOIN PERSONNEL p ON p.code_specialite = s.code_specialite
  JOIN FONCTION f  ON f.code_fonction   = p.code_fonction
 WHERE f.libelle_fonction = 'médecin'
   AND p.compte_actif
 GROUP BY s.code_specialite, s.libelle_specialite
 ORDER BY s.libelle_specialite;


-- ---------------------------------------------------------------------
-- Étape 2 — Médecins de la spécialité choisie
-- PERSONNEL joint à FONCTION et SPECIALITE : fonction « médecin »,
-- spécialité de l'étape 1, compte actif. L'unité (jointure externe : un
-- médecin peut ne pas en avoir) donne le lieu et le téléphone du service.
-- $1 : code_specialite
-- ---------------------------------------------------------------------
SELECT p.matricule,
       p.prenom_personnel     AS prenom,
       p.nom_personnel        AS nom,             -- monogramme calculé à l'écran
       s.code_specialite,
       s.libelle_specialite   AS specialite,
       u.libelle_unite        AS unite,
       u.batiment,                                -- lieu : « Bâtiment A, étage 2 »
       u.etage,
       u.telephone_unite
  FROM PERSONNEL p
  JOIN FONCTION f   ON f.code_fonction   = p.code_fonction
  JOIN SPECIALITE s ON s.code_specialite = p.code_specialite
  LEFT JOIN UNITE u ON u.code_unite      = p.code_unite
 WHERE f.libelle_fonction = 'médecin'
   AND p.compte_actif
   AND p.code_specialite = $1
 ORDER BY p.nom_personnel, p.prenom_personnel;

-- Variante : un médecin précis (parcours préparé depuis un créneau de
-- l'agenda de la secrétaire). Même SELECT, avec :
--    AND p.matricule = $1


-- ---------------------------------------------------------------------
-- Étape 3 — Disponibilités d'un mois : UNE requête par mois affiché
-- Tous les rendez-vous du médecin sur le mois, quel que soit leur statut :
--  - planifié et honoré occupent leur durée (duree_rdv) ;
--  - annulé libère son temps, mais son heure de début reste refusée par
--    uq_rdv_creneau (matricule, date_rdv, heure_rdv), qui porte aussi sur
--    les lignes annulées.
-- Les créneaux (9 h à 17 h, toutes les 30 minutes) sont calculés dans
-- l'application, à partir de cette seule liste : pas une requête par jour.
-- $1 : matricule   $2 : premier jour du mois, 'AAAA-MM-01'
-- ---------------------------------------------------------------------
SELECT date_rdv,
       to_char(heure_rdv, 'HH24:MI') AS heure,
       duree_rdv,
       statut_rdv
  FROM RENDEZ_VOUS
 WHERE matricule = $1
   AND date_rdv >= $2::date
   AND date_rdv <  ($2::date + INTERVAL '1 month');
-- Le contrôle « médecin actif » de l'étape 2 est refait avant cette requête
-- (même SELECT, filtré sur le matricule) : un médecin désactivé entre-temps
-- n'a plus de calendrier.


-- ---------------------------------------------------------------------
-- Étape 4 — Confirmation, dans une transaction
-- La liste affichée ne protège de rien : deux patients peuvent choisir le
-- même créneau à la même seconde. Le serveur refait donc tout le contrôle.
-- ---------------------------------------------------------------------
BEGIN;

-- 4.1 Verrou sur la ligne du médecin : deux réservations pour le même
--     médecin passent l'une après l'autre. FOR NO KEY UPDATE ne bloque pas
--     les insertions qui ne font que référencer ce matricule (prescriptions…).
--     Aucune ligne : le médecin n'existe pas ou ne reçoit plus -> refus.
--     $1 : matricule
SELECT p.matricule
  FROM PERSONNEL p
  JOIN FONCTION f ON f.code_fonction = p.code_fonction
 WHERE p.matricule = $1
   AND f.libelle_fonction = 'médecin'
   AND p.compte_actif
   FOR NO KEY UPDATE OF p;

-- 4.2 Rendez-vous du médecin ce jour-là, relus APRÈS le verrou : le calcul
--     des créneaux libres est refait ; si l'heure demandée n'y est plus,
--     réponse « créneau pris » (409) et l'écran recharge le mois.
--     $1 : matricule   $2 : date
SELECT to_char(heure_rdv, 'HH24:MI') AS heure, duree_rdv, statut_rdv
  FROM RENDEZ_VOUS
 WHERE matricule = $1
   AND date_rdv  = $2;

-- 4.3 Le patient n'a pas déjà un rendez-vous (non annulé) qui chevauche
--     celui-ci, chez ce médecin ou un autre.
--     $1 : num_dossier   $2 : date   $3 : heure   $4 : durée (30)
SELECT 1
  FROM RENDEZ_VOUS
 WHERE num_dossier = $1
   AND date_rdv    = $2
   AND statut_rdv <> 'annulé'
   AND heure_rdv < $3::time + make_interval(mins => $4::int)
   AND heure_rdv + make_interval(mins => duree_rdv) > $3::time
 LIMIT 1;

-- 4.4 Insertion au statut « planifié ». Le numéro suit le plus grand
--     existant (RDV0014, RDV0015…) sans être tronqué au-delà de 9999.
--     date_prise_rdv = aujourd'hui, donc ck_rdv_prise (date_prise_rdv <=
--     date_rdv) est respectée : on ne réserve jamais dans le passé.
--     Dernier filet : uq_rdv_creneau. Si un rendez-vous est arrivé par une
--     autre voie que ce verrou, la base refuse (erreur 23505 sur
--     uq_rdv_creneau) ; l'application répond « créneau pris », sans jamais
--     afficher l'erreur SQL. Une collision sur la clé primaire (deux
--     réservations simultanées chez deux médecins différents) relance la
--     transaction, trois fois au plus.
--     $1 date  $2 heure  $3 durée  $4 motif  $5 aujourd'hui  $6 num_dossier  $7 matricule
INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv,
                         statut_rdv, date_prise_rdv, num_dossier, matricule)
SELECT 'RDV' || LPAD(n::text, GREATEST(4, length(n::text)), '0'),
       $1, $2, $3, $4, 'planifié', $5, $6, $7
  FROM (SELECT COALESCE(MAX(SUBSTRING(num_rdv FROM 4)::int), 0) + 1 AS n
          FROM RENDEZ_VOUS
         WHERE num_rdv ~ '^RDV[0-9]+$') suivant
RETURNING num_rdv;

COMMIT;


-- ---------------------------------------------------------------------
-- Étape préalable (secrétaire) — Recherche du patient
-- Requête déjà en place pour la recherche de l'en-tête (routes/patients.js,
-- commentée dans requetes_dossier_patient.sql) : nom, prénom ou numéro de
-- dossier, jokers de LIKE neutralisés. Réutilisée telle quelle.
-- ---------------------------------------------------------------------


-- =====================================================================
-- Manques du schéma (rien n'a été créé ni modifié)
-- =====================================================================
-- 1. uq_rdv_creneau porte aussi sur les rendez-vous annulés. Un créneau
--    libéré par une annulation ne peut donc plus être repris À LA MÊME
--    HEURE : la base refuserait l'insertion. Le calcul le retire de la
--    liste (seule l'heure de début exacte ; le reste du temps est libéré).
--    Pour réutiliser ces créneaux, il faudrait un index unique partiel
--    (… WHERE statut_rdv <> 'annulé'), ce qui modifie le schéma.
-- 2. Aucune table d'horaires ni de jours de consultation par médecin :
--    9 h - 17 h du lundi au vendredi pour tous, fixé dans l'application.
--    Ni congés, ni absences, ni jours fériés (le 25 décembre est proposé).
-- 3. Pas de durée de consultation par médecin, spécialité ou type d'acte :
--    toute réservation dure 30 minutes.
-- 4. Pas de lieu de consultation propre : le lieu affiché est l'unité du
--    médecin (bâtiment, étage), et « Non renseigné » s'il n'en a pas.
-- 5. Pas de téléphone de secrétariat : le panneau « Besoin d'un rendez-vous
--    plus tôt ? » donne le téléphone de l'unité du médecin.
-- 6. Pas de trace de qui a pris le rendez-vous (patient en ligne ou
--    secrétaire) : seule date_prise_rdv existe.
