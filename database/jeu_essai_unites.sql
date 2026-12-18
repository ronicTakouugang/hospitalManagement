-- =====================================================================
-- Complément du jeu d'essai pour l'écran « Unités et lits ».
-- Chargé après jeu_essai.sql (server/scripts/charger-sql.js).
-- Aucune table ni colonne n'est ajoutée.
--
-- Pourquoi : les quatre responsables d'unité du jeu d'essai (P004, P006,
-- P010, P011) dirigent déjà chacun une unité, et uq_unite_responsable
-- interdit d'en diriger deux. Sans un responsable libre, « Changer de
-- responsable » et « Créer une unité » n'auraient aucun candidat.
--
-- Ordre d'alimentation (UNITE -> PERSONNEL et PERSONNEL -> UNITE) :
--   1. le responsable s'enregistre SANS unité (code_unite NULL) ;
--   2. l'unité le désigne (matricule_responsable, obligatoire) ;
--   3. on le rattache à l'unité (UPDATE PERSONNEL SET code_unite).
-- Ici on s'arrête à l'étape 1 : P013 attend une unité. Les étapes 2 et 3
-- sont faites par l'écran, dans une transaction (server/src/routes/unites.js).
-- Mot de passe de démonstration : le même que les autres comptes.
-- =====================================================================

INSERT INTO PERSONNEL (matricule, nom_personnel, prenom_personnel, date_naissance_personnel,
                       date_embauche, telephone_pro, email_pro, mot_de_passe, compte_actif,
                       code_fonction, code_specialite, code_unite) VALUES
    ('P013', 'Perrin', 'Lucie', '1982-03-22', '2013-06-10', '01 42 55 89 80', 'lucie.perrin@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE, 'RESP', NULL, NULL);
