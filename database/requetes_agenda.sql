-- =====================================================================
-- Agenda de la secrétaire médicale : requêtes de l'écran.
-- Une seule grille, deux vues :
--   - semaine : un médecin, les cinq jours ouvrés en colonnes ;
--   - jour    : un jour, tous les médecins actifs en colonnes.
-- Code : server/src/routes/agenda.js (mêmes textes SQL).
-- Les valeurs passent toujours en paramètres ($1, $2…).
-- Aucune table ni colonne n'est ajoutée : le schéma rendu est inchangé.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Médecins proposés dans le sélecteur (et colonnes de la vue jour)
-- « Médecin » = PERSONNEL dont la FONCTION est « médecin », compte actif.
-- ---------------------------------------------------------------------
SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
       s.libelle_specialite AS specialite
  FROM PERSONNEL pe
  JOIN FONCTION f        ON f.code_fonction = pe.code_fonction
  LEFT JOIN SPECIALITE s ON s.code_specialite = pe.code_specialite
 WHERE f.libelle_fonction = 'médecin' AND pe.compte_actif
 ORDER BY pe.nom_personnel, pe.prenom_personnel;


-- ---------------------------------------------------------------------
-- 2. Rendez-vous de la plage affichée
-- $1 = matricules des colonnes (un seul en vue semaine, tous en vue jour)
-- $2, $3 = premier et dernier jour (lundi et vendredi, ou deux fois le
--          même jour en vue jour).
-- Les annulés sont gardés : la grille les montre grisés et barrés.
-- Le lieu vient de l'unité du médecin (bâtiment, étage) : le schéma n'a
-- pas de cabinet ni de salle (voir les manques, plus bas).
-- ---------------------------------------------------------------------
SELECT r.num_rdv         AS id,
       r.date_rdv        AS date,
       r.heure_rdv       AS heure,
       r.duree_rdv       AS duree,
       r.motif_rdv       AS motif,
       r.statut_rdv      AS statut,
       r.date_prise_rdv  AS "datePrise",
       r.matricule,
       p.num_dossier     AS dossier,
       p.prenom_patient  AS prenom,
       p.nom_patient     AS nom,
       p.date_naissance  AS "dateNaissance",
       pe.prenom_personnel AS "prenomMedecin",
       pe.nom_personnel    AS "nomMedecin",
       u.libelle_unite     AS unite,
       u.batiment,
       u.etage
  FROM RENDEZ_VOUS r
  JOIN PATIENT p    ON p.num_dossier = r.num_dossier
  JOIN PERSONNEL pe ON pe.matricule  = r.matricule
  LEFT JOIN UNITE u ON u.code_unite  = pe.code_unite
 WHERE r.matricule = ANY($1::varchar[])
   AND r.date_rdv BETWEEN $2 AND $3
 ORDER BY r.date_rdv, r.heure_rdv;

-- Index utilisé pour la plage de dates
-- ------------------------------------
-- Aucun index n'est créé pour l'agenda. Le schéma a déjà
--   uq_rdv_creneau UNIQUE (matricule, date_rdv, heure_rdv)
-- et le filtre suit l'ordre de ses colonnes : égalité sur matricule, puis
-- intervalle sur date_rdv. PostgreSQL descend dans l'index pour chaque
-- matricule de $1 et ne lit que les entrées de la plage, déjà triées par
-- date puis heure.
--
-- Plan relevé sur la base de démonstration (PostgreSQL 18) :
--
--   EXPLAIN SELECT num_rdv FROM RENDEZ_VOUS r
--    WHERE r.matricule = ANY('{P001}') AND r.date_rdv BETWEEN '2026-12-14' AND '2026-12-18';
--
--   Index Scan using uq_rdv_creneau on rendez_vous r
--     Index Cond: ((matricule = ANY ('{P001}')) AND (date_rdv >= '2026-12-14')
--                  AND (date_rdv <= '2026-12-18'))
--
-- La vue jour (quatre matricules, un seul jour) donne le même plan, avec
-- '{P001,P002,P003,P009}' dans la condition. Le jeu d'essai n'a que 21
-- rendez-vous : le plan est le même avec ou sans enable_seqscan = off.
--
-- Un index sur date_rdv seule ne servirait qu'à une requête « tous les
-- médecins, toutes les dates » : l'écran n'en fait pas, il n'est pas créé.


-- ---------------------------------------------------------------------
-- 3. Chiffres de la période (carte « Cette semaine » / « Ce jour »)
-- Comptés en base, mêmes paramètres et même index que la requête 2.
-- ---------------------------------------------------------------------
SELECT (COUNT(*) FILTER (WHERE statut_rdv <> 'annulé'))::int AS "rendezVous",
       (COUNT(*) FILTER (WHERE statut_rdv =  'annulé'))::int AS annules
  FROM RENDEZ_VOUS
 WHERE matricule = ANY($1::varchar[])
   AND date_rdv BETWEEN $2 AND $3;

-- Créneaux libres : pas de SQL dédié. Le serveur reprend les rendez-vous
-- de la requête 2 et appelle, pour chaque colonne, creneauxLibres() de
-- commun/creneaux.js, la fonction de la prise de rendez-vous (import, pas
-- de copie). Mêmes règles : 9 h – 17 h, pas de 30 minutes, jours ouvrés
-- hors jours fériés, créneaux passés exclus, heure de début d'un
-- rendez-vous annulé toujours bloquée (voir le manque 6).


-- ---------------------------------------------------------------------
-- 4. Annulation (jamais de DELETE)
-- $1 = num_rdv, $2 = date du jour.
-- Une seule instruction : seul un rendez-vous encore « planifié » et pas
-- encore passé change de statut. Zéro ligne renvoyée = déjà annulé,
-- honoré ou passé (réponse 409). Deux annulations simultanées : la
-- seconde trouve zéro ligne.
-- ---------------------------------------------------------------------
UPDATE RENDEZ_VOUS
   SET statut_rdv = 'annulé'
 WHERE num_rdv = $1
   AND statut_rdv = 'planifié'
   AND date_rdv >= $2
RETURNING num_rdv AS id;


-- =====================================================================
-- Manques du schéma constatés pour cet écran (rien n'a été créé)
-- =====================================================================
-- 1. Jours fériés : aucune table. Ils sont une constante JOURS_FERIES
--    dans commun/creneaux.js (2026 et 2027), partagée par l'agenda et la
--    prise de rendez-vous. À compléter avant 2028.
-- 2. Cabinet ou salle de consultation : aucune colonne. L'écran affiche
--    l'unité du médecin (libellé, bâtiment, étage).
-- 3. Auteur de la prise de rendez-vous (patient en ligne ou secrétariat) :
--    aucune colonne. Le détail affiche « Pris le » sans « par … ».
-- 4. Statut « en cours » : absent de la contrainte sur statut_rdv
--    (planifié, honoré, annulé). L'écran le déduit de l'heure : un
--    rendez-vous planifié dont la plage contient l'heure actuelle.
-- 5. Horaires de travail par médecin : aucune table. Tous les médecins
--    reçoivent du lundi au vendredi, 9 h – 17 h (dernier créneau 16 h 30).
-- 6. uq_rdv_creneau couvre aussi les lignes annulées : après une
--    annulation, l'heure de début exacte reste bloquée pour ce médecin
--    (la base refuserait l'insertion). Les autres minutes sont libérées.
-- 7. Le jeu d'essai contient des rendez-vous hors règles : RDV0010 le
--    25 décembre (Noël) et RDV0001 à 8 h 30, avant l'ouverture. La grille
--    les affiche quand même : le premier dans la colonne grisée du jour
--    férié, le second ramené en haut de la grille avec son heure réelle.
-- 8. Pas de contrainte qui empêche deux rendez-vous d'un même médecin de
--    se chevaucher (seule l'heure de début est unique) : la grille partage
--    alors la largeur de la colonne entre eux.
