-- =====================================================================
-- Jeu d'essai - Systeme de gestion hospitaliere (PostgreSQL)
-- Execute automatiquement apres schema_postgres.sql au premier demarrage
-- (ou avec : npm run base:reinit).
--
-- Tous les comptes de test ont le mot de passe : Hopital2026!
-- (empreintes bcrypt generees avec : npm run empreinte -- "Hopital2026!")
--
-- Les dates sont relatives a CURRENT_DATE : le tableau de bord affiche
-- toujours des rendez-vous « du jour », quel que soit le jour du test.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Referentiels
-- ---------------------------------------------------------------------

INSERT INTO VILLE (code_insee, nom_ville, code_postal) VALUES
    ('75112', 'Paris 12e Arrondissement', '75012'),
    ('93048', 'Montreuil',                '93100'),
    ('94080', 'Vincennes',                '94300');

INSERT INTO FONCTION (code_fonction, libelle_fonction) VALUES
    ('MED',  'médecin'),
    ('INF',  'infirmier'),
    ('SEC',  'secrétaire médicale'),
    ('RESP', 'responsable d''unité'),
    ('ADM',  'administrateur');

INSERT INTO SPECIALITE (code_specialite, libelle_specialite) VALUES
    ('CARD', 'Cardiologie'),
    ('MEDG', 'Médecine générale'),
    ('PNEU', 'Pneumologie');

INSERT INTO MEDICAMENT (code_medicament, denomination_medicament, forme_galenique, dosage_unitaire) VALUES
    ('PARA500',  'Paracétamol',      'comprimé',   '500 mg'),
    ('AMOX500',  'Amoxicilline',     'gélule',     '500 mg'),
    ('HEPA5000', 'Héparine sodique', 'injectable', '5000 UI/mL'),
    ('FURO40',   'Furosémide',       'comprimé',   '40 mg');

-- ---------------------------------------------------------------------
-- 2. Personnel, unites, puis rattachement
-- UNITE.matricule_responsable est obligatoire et pointe vers PERSONNEL,
-- PERSONNEL.code_unite pointe vers UNITE : on insere le personnel sans
-- unite, puis les unites, puis on met a jour le personnel.
-- ---------------------------------------------------------------------

INSERT INTO PERSONNEL (matricule, nom_personnel, prenom_personnel, date_naissance_personnel,
                       date_embauche, telephone_pro, email_pro, mot_de_passe, compte_actif,
                       code_fonction, code_specialite, code_unite) VALUES
    ('P001', 'Martin',  'Claire', '1981-04-12', '2012-09-01', '01 43 00 10 01', 'claire.martin@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'MED',  'CARD', NULL),
    ('P002', 'Benali',  'Karim',  '1990-11-03', '2016-03-14', '01 43 00 10 02', 'karim.benali@hopital.fr',
     '$2b$10$IeKFldGExa4YB9/7mTZGZu3lyzoi1xQGfLXydsYdq9i20gTEL6naK', TRUE,  'INF',  NULL,   NULL),
    ('P003', 'Lefèvre', 'Sophie', '1987-06-21', '2018-01-08', '01 43 00 10 03', 'sophie.lefevre@hopital.fr',
     '$2b$10$uU0Y91OajWAAjHr6bm4MpOJF4auHpqwllkcOD1DbqDBQ8A5QvSeF6', TRUE,  'SEC',  NULL,   NULL),
    ('P004', 'Dupont',  'Jean',   '1975-02-17', '2005-10-03', '01 43 00 10 04', 'jean.dupont@hopital.fr',
     '$2b$10$bD1DpExmwZAOeoaKMhmGTO8DpdOl4Q.0sY82KdMtHsQqCg5MPOgx.', TRUE,  'RESP', NULL,   NULL),
    ('P005', 'Haddad',  'Nadia',  '1984-09-30', '2014-05-19', '01 43 00 10 05', 'nadia.haddad@hopital.fr',
     '$2b$10$ktDRsty5ipq37qGxrjC5tetklB.JKyO9Wy/KKgRN6FcJuxLXvm9Ry', TRUE,  'ADM',  NULL,   NULL),
    ('P006', 'Roussel', 'Marc',   '1978-12-05', '2009-02-02', '01 43 00 10 06', 'marc.roussel@hopital.fr',
     '$2b$10$qp1ghHP4gT53OVcjhe994eK3WUoK2F9erFn.qaoT.LdOPJknX3iBi', TRUE,  'RESP', NULL,   NULL),
    ('P007', 'Nguyen',  'Thomas', '1985-07-14', '2015-11-16', '01 43 00 10 07', 'thomas.nguyen@hopital.fr',
     '$2b$10$BOrkAg9n6aHS1jX6Gt8U3eNyjgKpYC.8hr9M1W0hhWYskKDcW04GC', TRUE,  'MED',  'MEDG', NULL),
    -- compte desactive : sert a verifier que la connexion est refusee
    ('P008', 'Moreau',  'Julie',  '1992-03-08', '2019-06-03', NULL,             'julie.moreau@hopital.fr',
     '$2b$10$1n6qKN4XK783Nx1axDerd.pDLG5PfCWCox0x2A8T7gkyCzxAy41eC', FALSE, 'INF',  NULL,   NULL);

INSERT INTO UNITE (code_unite, libelle_unite, batiment, etage, telephone_unite, matricule_responsable) VALUES
    ('CARDIO', 'Cardiologie',      'Bâtiment A', 2, '01 43 00 20 00', 'P004'),
    ('MEDINT', 'Médecine interne', 'Bâtiment B', 1, '01 43 00 30 00', 'P006');

UPDATE PERSONNEL SET code_unite = 'CARDIO' WHERE matricule IN ('P001', 'P002', 'P003', 'P004', 'P008');
UPDATE PERSONNEL SET code_unite = 'MEDINT' WHERE matricule IN ('P006', 'P007');

-- ---------------------------------------------------------------------
-- 3. Lits
-- Cardiologie : 2 occupes (01, 03), 3 libres (02, 04, 05), 1 hors service (06)
-- Medecine interne : 1 occupe (02), 2 libres (01, 03), 1 hors service (04)
-- ---------------------------------------------------------------------

INSERT INTO LIT (code_unite, num_lit, type_lit, num_chambre, lit_hors_service) VALUES
    ('CARDIO', '01', 'soins continus', '201', FALSE),
    ('CARDIO', '02', 'soins continus', '201', FALSE),
    ('CARDIO', '03', 'standard',       '202', FALSE),
    ('CARDIO', '04', 'standard',       '202', FALSE),
    ('CARDIO', '05', 'standard',       '203', FALSE),
    ('CARDIO', '06', 'isolement',      '204', TRUE),
    ('MEDINT', '01', 'standard',       '101', FALSE),
    ('MEDINT', '02', 'standard',       '101', FALSE),
    ('MEDINT', '03', 'isolement',      '102', FALSE),
    ('MEDINT', '04', 'standard',       '103', TRUE);

-- ---------------------------------------------------------------------
-- 4. Patients (seul PAT0001 a un compte en ligne actif)
-- ---------------------------------------------------------------------

INSERT INTO PATIENT (num_dossier, num_secu, nom_patient, prenom_patient, date_naissance, sexe,
                     numero_voie, libelle_voie, telephone_patient, email_patient,
                     date_creation_dossier, nom_contact_urgence, telephone_contact_urgence,
                     mot_de_passe, compte_actif, code_insee) VALUES
    ('PAT0001', '288057511200123', 'Diallo',    'Amina',   '1988-05-23', 'F', '14',  'rue de Charenton',        '06 12 34 56 01',
     'amina.diallo@mail.fr', '2024-02-10', 'Moussa Diallo', '06 12 34 56 11',
     '$2b$10$AeptUeYo7r4oxJX5hp7QXuoPjzcuhJWljUmYzoRZ/sUwKq7rJlsRO', TRUE, '75112'),
    ('PAT0002', '149029304800245', 'Garnier',   'Robert',  '1949-02-11', 'M', '3',   'avenue Pasteur',          '06 12 34 56 02',
     NULL, '2023-11-05', 'Hélène Garnier', '06 12 34 56 12', NULL, FALSE, '93048'),
    ('PAT0003', '262119408000367', 'Petit',     'Monique', '1962-11-29', 'F', '27',  'rue de Fontenay',         '06 12 34 56 03',
     NULL, '2025-06-18', NULL, NULL, NULL, FALSE, '94080'),
    ('PAT0004', '175077511200489', 'Kouassi',   'Yao',     '1975-07-04', 'M', '102', 'boulevard Diderot',       '06 12 34 56 04',
     NULL, '2026-01-22', 'Awa Kouassi', '06 12 34 56 14', NULL, FALSE, '75112'),
    ('PAT0005', '293039304800511', 'Lambert',   'Chloé',   '1993-03-15', 'F', '8',   'rue de Paris',            '06 12 34 56 05',
     NULL, '2026-09-30', NULL, NULL, NULL, FALSE, '93048'),
    ('PAT0006', '158109408000633', 'Fernandes', 'Paulo',   '1958-10-02', 'M', '45',  'avenue de la République', '06 12 34 56 06',
     NULL, '2022-04-14', 'Rosa Fernandes', '06 12 34 56 16', NULL, FALSE, '94080');

-- ---------------------------------------------------------------------
-- 5. Rendez-vous (dont 5 aujourd'hui)
-- ---------------------------------------------------------------------

INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv, statut_rdv,
                         date_prise_rdv, num_dossier, matricule) VALUES
    ('RDV0001', CURRENT_DATE,      '08:30', 30, 'Contrôle post-opératoire',          'honoré',   CURRENT_DATE - 14, 'PAT0004', 'P001'),
    ('RDV0002', CURRENT_DATE,      '09:30', 30, 'Suivi hypertension',                'planifié', CURRENT_DATE - 10, 'PAT0001', 'P001'),
    ('RDV0003', CURRENT_DATE,      '11:00', 45, 'Douleurs thoraciques à l''effort',  'planifié', CURRENT_DATE - 2,  'PAT0005', 'P001'),
    ('RDV0004', CURRENT_DATE,      '14:00', 30, 'Lecture d''électrocardiogramme',    'annulé',   CURRENT_DATE - 7,  'PAT0006', 'P001'),
    ('RDV0005', CURRENT_DATE,      '10:00', 20, 'Renouvellement d''ordonnance',      'planifié', CURRENT_DATE - 5,  'PAT0002', 'P007'),
    ('RDV0006', CURRENT_DATE + 7,  '15:30', 30, 'Résultats du bilan sanguin',        'planifié', CURRENT_DATE - 1,  'PAT0001', 'P001'),
    ('RDV0007', CURRENT_DATE + 21, '09:00', 20, 'Consultation de médecine générale', 'planifié', CURRENT_DATE,      'PAT0001', 'P007'),
    ('RDV0008', CURRENT_DATE - 30, '16:00', 30, 'Angine',                            'honoré',   CURRENT_DATE - 32, 'PAT0001', 'P007');

-- ---------------------------------------------------------------------
-- 6. Hospitalisations : 3 en cours avec lit, 2 en attente de lit, 1 terminee
-- ---------------------------------------------------------------------

INSERT INTO HOSPITALISATION (num_hospitalisation, date_entree, date_sortie, motif_admission,
                             mode_sortie, num_dossier, code_unite, num_lit) VALUES
    ('HOS0001', CURRENT_DATE - 5,  NULL,              'Insuffisance cardiaque décompensée', NULL,       'PAT0002', 'CARDIO', '01'),
    ('HOS0002', CURRENT_DATE - 2,  NULL,              'Trouble du rythme cardiaque',        NULL,       'PAT0003', 'CARDIO', '03'),
    ('HOS0003', CURRENT_DATE - 1,  NULL,              'Pneumopathie',                       NULL,       'PAT0004', 'MEDINT', '02'),
    ('HOS0004', CURRENT_DATE,      NULL,              'Malaise avec perte de connaissance', NULL,       'PAT0005', NULL,     NULL),
    ('HOS0005', CURRENT_DATE - 1,  NULL,              'Bilan de chute à domicile',          NULL,       'PAT0006', NULL,     NULL),
    ('HOS0006', CURRENT_DATE - 40, CURRENT_DATE - 32, 'Œdème pulmonaire',                   'domicile', 'PAT0002', 'CARDIO', '02');

-- ---------------------------------------------------------------------
-- 7. Prescriptions
-- En cours dans l'unite Cardiologie : PRE0001 et PRE0002.
-- PRE0003 (sejour termine) et PRE0004 (suite a un rendez-vous) ne
-- doivent pas etre comptees.
-- ---------------------------------------------------------------------

INSERT INTO PRESCRIPTION (num_prescription, date_prescription, observations_prescription,
                          matricule, num_rdv, num_hospitalisation) VALUES
    ('PRE0001', CURRENT_DATE - 4,  'Surveillance de la diurèse et du poids quotidien.', 'P001', NULL,      'HOS0001'),
    ('PRE0002', CURRENT_DATE - 2,  NULL,                                                'P001', NULL,      'HOS0002'),
    ('PRE0003', CURRENT_DATE - 38, NULL,                                                'P001', NULL,      'HOS0006'),
    ('PRE0004', CURRENT_DATE - 30, 'Revoir si fièvre persistante après 72 h.',          'P007', 'RDV0008', NULL);

INSERT INTO LIGNE_PRESCRIPTION (num_prescription, code_medicament, posologie, duree_traitement, quantite_prescrite) VALUES
    ('PRE0001', 'HEPA5000', '1 injection matin et soir',            10, 20),
    ('PRE0001', 'FURO40',   '1 comprimé le matin',                  14, 14),
    ('PRE0002', 'PARA500',  '1 comprimé toutes les 6 h si douleur',  5, 20),
    ('PRE0003', 'PARA500',  '1 comprimé 3 fois par jour',            3,  9),
    ('PRE0004', 'AMOX500',  '2 gélules matin et soir',               7, 28);
