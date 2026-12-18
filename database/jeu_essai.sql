-- =====================================================================
-- Jeu d'essai - Systeme de gestion hospitaliere (PostgreSQL)
-- Execute automatiquement apres schema_postgres.sql au premier demarrage
-- (ou avec : npm run base:reinit).
--
-- Tous les comptes de test ont le mot de passe : Hopital2026!
-- (empreintes bcrypt generees avec : npm run empreinte -- "Hopital2026!")
--
-- Les dates sont relatives a CURRENT_DATE (et au lundi de la semaine
-- en cours) : les tableaux de bord affichent toujours une journee et une
-- semaine remplies, quel que soit le jour du test.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Referentiels
-- ---------------------------------------------------------------------

INSERT INTO VILLE (code_insee, nom_ville, code_postal) VALUES
    ('75112', 'Paris 12e Arrondissement', '75012'),
    ('93048', 'Montreuil',                '93100'),
    ('94080', 'Vincennes',                '94300'),
    ('94067', 'Saint-Mandé',              '94160'),
    ('93066', 'Saint-Denis',              '93200'),
    -- Communes supplementaires : de quoi tester l'autocompletion
    ('75101', 'Paris 1er Arrondissement',  '75001'),
    ('75111', 'Paris 11e Arrondissement',  '75011'),
    ('75120', 'Paris 20e Arrondissement',  '75020'),
    ('92049', 'Montrouge',                '92120'),
    ('92012', 'Boulogne-Billancourt',     '92100'),
    ('92050', 'Nanterre',                 '92000'),
    ('93006', 'Bagnolet',                 '93170'),
    ('93008', 'Bobigny',                  '93000'),
    ('93051', 'Noisy-le-Grand',           '93160'),
    ('93055', 'Pantin',                   '93500'),
    ('93064', 'Rosny-sous-Bois',          '93110'),
    ('94028', 'Créteil',                  '94000'),
    ('94033', 'Fontenay-sous-Bois',       '94120'),
    ('94041', 'Ivry-sur-Seine',           '94200'),
    ('94081', 'Vitry-sur-Seine',          '94400'),
    ('78646', 'Versailles',               '78000'),
    ('45208', 'Montargis',                '45200'),
    ('82121', 'Montauban',                '82000'),
    ('34172', 'Montpellier',              '34000'),
    ('69123', 'Lyon',                     '69001'),
    ('13055', 'Marseille',                '13001'),
    ('31555', 'Toulouse',                 '31000'),
    ('59350', 'Lille',                    '59000'),
    ('33063', 'Bordeaux',                 '33000'),
    ('44109', 'Nantes',                   '44000'),
    ('2A004', 'Ajaccio',                  '20000'),
    ('97411', 'Saint-Denis',              '97400');

INSERT INTO FONCTION (code_fonction, libelle_fonction) VALUES
    ('MED',  'médecin'),
    ('INF',  'infirmier'),
    ('SEC',  'secrétaire médicale'),
    ('RESP', 'responsable d''unité'),
    ('ADM',  'administrateur');

INSERT INTO SPECIALITE (code_specialite, libelle_specialite) VALUES
    ('CARD', 'Cardiologie'),
    ('MEDG', 'Médecine générale'),
    ('PNEU', 'Pneumologie'),
    ('DERM', 'Dermatologie');

INSERT INTO MEDICAMENT (code_medicament, denomination_medicament, forme_galenique, dosage_unitaire) VALUES
    ('PARA500',  'Paracétamol',      'comprimé',   '500 mg'),
    ('PARA1000', 'Paracétamol',      'comprimé',   '1 g'),
    ('AMOX500',  'Amoxicilline',     'gélule',     '500 mg'),
    ('HEPA5000', 'Héparine sodique', 'injectable', '5000 UI/mL'),
    ('FURO40',   'Furosémide',       'comprimé',   '40 mg'),
    ('CLOP75',   'Clopidogrel',      'comprimé',   '75 mg'),
    ('ATOR40',   'Atorvastatine',    'comprimé',   '40 mg'),
    ('BISO25',   'Bisoprolol',       'comprimé',   '2,5 mg'),
    ('AMLO5',    'Amlodipine',       'comprimé',   '5 mg'),
    ('PERI4',    'Périndopril',      'comprimé',   '4 mg');

-- ---------------------------------------------------------------------
-- 2. Personnel, unites, puis rattachement
-- UNITE.matricule_responsable est obligatoire et pointe vers PERSONNEL,
-- PERSONNEL.code_unite pointe vers UNITE : on insere le personnel sans
-- unite, puis les unites, puis on met a jour le personnel.
-- ---------------------------------------------------------------------

INSERT INTO PERSONNEL (matricule, nom_personnel, prenom_personnel, date_naissance_personnel,
                       date_embauche, telephone_pro, email_pro, mot_de_passe, compte_actif,
                       code_fonction, code_specialite, code_unite) VALUES
    ('P001', 'Martin',  'Claire', '1981-04-12', '2012-09-01', '01 42 55 89 23', 'claire.martin@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'MED',  'CARD', NULL),
    ('P002', 'Benali',  'Karim',  '1990-11-03', '2016-03-14', '01 42 55 89 31', 'karim.benali@hopital.fr',
     '$2b$10$IeKFldGExa4YB9/7mTZGZu3lyzoi1xQGfLXydsYdq9i20gTEL6naK', TRUE,  'INF',  NULL,   NULL),
    ('P003', 'Lefèvre', 'Sophie', '1987-06-21', '2018-01-08', '01 42 55 89 40', 'sophie.lefevre@hopital.fr',
     '$2b$10$uU0Y91OajWAAjHr6bm4MpOJF4auHpqwllkcOD1DbqDBQ8A5QvSeF6', TRUE,  'SEC',  NULL,   NULL),
    ('P004', 'Dupont',  'Jean',   '1975-02-17', '2019-10-03', '01 42 55 89 12', 'jean.dupont@hopital.fr',
     '$2b$10$bD1DpExmwZAOeoaKMhmGTO8DpdOl4Q.0sY82KdMtHsQqCg5MPOgx.', TRUE,  'RESP', NULL,   NULL),
    ('P005', 'Haddad',  'Nadia',  '1984-09-30', '2014-05-19', '01 42 55 89 05', 'nadia.haddad@hopital.fr',
     '$2b$10$ktDRsty5ipq37qGxrjC5tetklB.JKyO9Wy/KKgRN6FcJuxLXvm9Ry', TRUE,  'ADM',  NULL,   NULL),
    ('P006', 'Roussel', 'Marc',   '1978-12-05', '2009-02-02', '01 42 55 89 16', 'marc.roussel@hopital.fr',
     '$2b$10$qp1ghHP4gT53OVcjhe994eK3WUoK2F9erFn.qaoT.LdOPJknX3iBi', TRUE,  'RESP', NULL,   NULL),
    ('P007', 'Nguyen',  'Thomas', '1985-07-14', '2015-11-16', '01 42 55 89 27', 'thomas.nguyen@hopital.fr',
     '$2b$10$BOrkAg9n6aHS1jX6Gt8U3eNyjgKpYC.8hr9M1W0hhWYskKDcW04GC', TRUE,  'MED',  'MEDG', NULL),
    -- compte desactive : sert a verifier que la connexion est refusee
    ('P008', 'Moreau',  'Julie',  '1992-03-08', '2019-06-03', NULL,             'julie.moreau@hopital.fr',
     '$2b$10$1n6qKN4XK783Nx1axDerd.pDLG5PfCWCox0x2A8T7gkyCzxAy41eC', FALSE, 'INF',  NULL,   NULL),
    ('P009', 'Benali',  'Sarah',  '1983-01-26', '2017-04-10', '01 42 55 89 52', 'sarah.benali@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'MED',  'DERM', NULL),
    ('P010', 'Aubert',  'Sophie', '1976-08-02', '2008-09-15', '01 42 55 89 60', 'sophie.aubert@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'RESP', NULL,   NULL),
    ('P011', 'Moreau',  'Luc',    '1980-05-19', '2011-01-03', '01 42 55 89 70', 'luc.moreau@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'RESP', NULL,   NULL),
    ('P012', 'Girard',  'Inès',   '1989-10-11', '2020-02-17', '01 42 55 89 34', 'ines.girard@hopital.fr',
     '$2b$10$f3wLBAT/xnczGg.JmN3a0Oq2Aad9J8FOzI37BdKvup0XSWp/jGZiG', TRUE,  'MED',  'PNEU', NULL);

INSERT INTO UNITE (code_unite, libelle_unite, batiment, etage, telephone_unite, matricule_responsable) VALUES
    ('CARDIO', 'Cardiologie',      'Bâtiment A', 2, '01 42 55 89 00', 'P004'),
    ('MEDINT', 'Médecine interne', 'Bâtiment B', 1, '01 42 55 88 00', 'P006'),
    ('CHIR',   'Chirurgie',        'Bâtiment A', 3, '01 42 55 87 00', 'P010'),
    ('PEDIA',  'Pédiatrie',        'Bâtiment C', 1, '01 42 55 86 00', 'P011');

UPDATE PERSONNEL SET code_unite = 'CARDIO' WHERE matricule IN ('P001', 'P002', 'P003', 'P004', 'P008');
UPDATE PERSONNEL SET code_unite = 'MEDINT' WHERE matricule IN ('P006', 'P007', 'P012');
UPDATE PERSONNEL SET code_unite = 'CHIR'   WHERE matricule IN ('P009', 'P010');
UPDATE PERSONNEL SET code_unite = 'PEDIA'  WHERE matricule = 'P011';

-- ---------------------------------------------------------------------
-- 3. Lits (le numero de lit reprend la chambre : 201-A, 201-B...)
-- Cardiologie : 3 occupes, 2 libres, 1 hors service (203-B)
-- ---------------------------------------------------------------------

INSERT INTO LIT (code_unite, num_lit, type_lit, num_chambre, lit_hors_service) VALUES
    ('CARDIO', '201-A', 'soins continus', '201', FALSE),
    ('CARDIO', '201-B', 'soins continus', '201', FALSE),
    ('CARDIO', '202-A', 'standard',       '202', FALSE),
    ('CARDIO', '202-B', 'standard',       '202', FALSE),
    ('CARDIO', '203-A', 'standard',       '203', FALSE),
    ('CARDIO', '203-B', 'isolement',      '203', TRUE),
    ('MEDINT', '101-A', 'standard',       '101', FALSE),
    ('MEDINT', '101-B', 'standard',       '101', FALSE),
    ('MEDINT', '102-A', 'isolement',      '102', FALSE),
    ('MEDINT', '103-A', 'standard',       '103', TRUE),
    ('CHIR',   '301-A', 'soins continus', '301', FALSE),
    ('CHIR',   '301-B', 'soins continus', '301', FALSE),
    ('CHIR',   '302-A', 'standard',       '302', FALSE),
    ('CHIR',   '302-B', 'standard',       '302', FALSE),
    ('CHIR',   '303-A', 'standard',       '303', FALSE),
    ('CHIR',   '303-B', 'standard',       '303', FALSE),
    ('CHIR',   '304-A', 'isolement',      '304', FALSE),
    ('CHIR',   '304-B', 'standard',       '304', FALSE),
    ('PEDIA',  '101-A', 'standard',       '101', FALSE),
    ('PEDIA',  '101-B', 'standard',       '101', FALSE),
    ('PEDIA',  '102-A', 'standard',       '102', FALSE),
    ('PEDIA',  '102-B', 'standard',       '102', FALSE),
    ('PEDIA',  '103-A', 'isolement',      '103', FALSE),
    ('PEDIA',  '103-B', 'standard',       '103', FALSE);

-- ---------------------------------------------------------------------
-- 4. Patients
-- PAT0001 a un compte en ligne actif ; PAT0006 a donne son adresse mais
-- n'a jamais active son compte (pas de mot de passe).
-- ---------------------------------------------------------------------

INSERT INTO PATIENT (num_dossier, num_secu, nom_patient, prenom_patient, date_naissance, sexe,
                     numero_voie, libelle_voie, telephone_patient, email_patient,
                     date_creation_dossier, nom_contact_urgence, telephone_contact_urgence,
                     mot_de_passe, compte_actif, code_insee) VALUES
    ('PAT0001', '288059304800158', 'Diallo',    'Amina',   '1988-05-23', 'F', '14',  'rue de Paris',            '06 42 18 90 77',
     'amina.diallo@mail.fr', '2024-02-10', 'Moussa Diallo', '06 42 18 90 78',
     '$2b$10$AeptUeYo7r4oxJX5hp7QXuoPjzcuhJWljUmYzoRZ/sUwKq7rJlsRO', TRUE, '93048'),
    ('PAT0002', '162039304800288', 'Garnier',   'Robert',  '1962-03-08', 'M', '3',   'avenue Pasteur',          '06 12 34 56 02',
     NULL, '2023-11-05', 'Hélène Garnier', '06 12 34 56 12', NULL, FALSE, '93048'),
    ('PAT0003', '251089408000357', 'Mercier',   'Hélène',  '1951-08-19', 'F', '27',  'rue de Fontenay',         '06 12 34 56 03',
     NULL, '2025-06-18', 'Paul Mercier', '06 12 34 56 13', NULL, FALSE, '94080'),
    ('PAT0004', '175077511200419', 'Kouassi',   'Yao',     '1975-07-04', 'M', '102', 'boulevard Diderot',       '06 12 34 56 04',
     NULL, '2026-01-22', 'Awa Kouassi', '06 12 34 56 14', NULL, FALSE, '75112'),
    ('PAT0005', '293039304800568', 'Lambert',   'Chloé',   '1993-03-15', 'F', '8',   'rue de la Mairie',        '06 12 34 56 05',
     NULL, '2026-09-30', NULL, NULL, NULL, FALSE, '93048'),
    ('PAT0006', '158109408000684', 'Fernandes', 'Paulo',   '1958-10-02', 'M', '45',  'avenue de la République', '06 12 34 56 06',
     'p.fernandes@mail.fr', '2022-04-14', 'Rosa Fernandes', '06 12 34 56 16', NULL, FALSE, '94080'),
    ('PAT0007', '252069406700771', 'Roy',       'Jeanne',  '1952-06-11', 'F', '6',   'rue Allard',              '06 12 34 56 07',
     NULL, CURRENT_DATE, 'Marc Roy', '06 12 34 56 17', NULL, FALSE, '94067'),
    ('PAT0008', '290017511200807', 'Simon',     'Léa',     '1990-01-20', 'F', '19',  'rue de Picpus',           '06 12 34 56 08',
     NULL, CURRENT_DATE - 1, NULL, NULL, NULL, FALSE, '75112'),
    ('PAT0009', '183099306600963', 'Aziz',      'Karim',   '1983-09-09', 'M', '2',   'rue Gabriel Péri',        '06 12 34 56 09',
     NULL, '2025-03-02', NULL, NULL, NULL, FALSE, '93066'),
    ('PAT0010', '147047511201076', 'Petit',     'Jean',    '1947-04-02', 'M', '11',  'rue de Reuilly',          '06 12 34 56 10',
     NULL, '2021-07-12', 'Anne Petit', '06 12 34 56 20', NULL, FALSE, '75112'),
    ('PAT0011', '117059408001168', 'Bernard',   'Lucas',   '2017-05-04', 'M', '33',  'rue du Midi',             '06 12 34 56 21',
     NULL, '2023-10-09', 'Claire Bernard', '06 12 34 56 22', NULL, FALSE, '94080'),
    ('PAT0012', '279129306601260', 'Belkacem',  'Nora',    '1979-12-01', 'F', '58',  'boulevard Anatole France', '06 12 34 56 23',
     NULL, '2024-08-27', NULL, NULL, NULL, FALSE, '93066'),
    ('PAT0013', '166027511201380', 'Henry',     'Paul',    '1966-02-14', 'M', '7',   'rue Crozatier',           '06 12 34 56 24',
     NULL, '2026-11-02', 'Sylvie Henry', '06 12 34 56 25', NULL, FALSE, '75112'),
    ('PAT0014', '285119406701479', 'Laurent',   'Marie',   '1985-11-30', 'F', '15',  'avenue Joffre',           '06 12 34 56 26',
     NULL, '2026-12-01', NULL, NULL, NULL, FALSE, '94067');

-- ---------------------------------------------------------------------
-- 5. Rendez-vous
-- ---------------------------------------------------------------------

-- Journee du jour, tous medecins
INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv, statut_rdv,
                         date_prise_rdv, num_dossier, matricule) VALUES
    ('RDV0001', CURRENT_DATE, '08:30', 30, 'Contrôle post-opératoire',          'honoré',   CURRENT_DATE - 14, 'PAT0004', 'P001'),
    ('RDV0002', CURRENT_DATE, '09:30', 30, 'Suivi hypertension',                'planifié', CURRENT_DATE - 10, 'PAT0001', 'P001'),
    ('RDV0003', CURRENT_DATE, '11:00', 45, 'Douleurs thoraciques à l''effort',  'planifié', CURRENT_DATE - 2,  'PAT0005', 'P001'),
    ('RDV0004', CURRENT_DATE, '14:00', 30, 'Lecture d''électrocardiogramme',    'annulé',   CURRENT_DATE - 7,  'PAT0006', 'P001'),
    ('RDV0005', CURRENT_DATE, '10:00', 30, 'Renouvellement d''ordonnance',      'planifié', CURRENT_DATE - 5,  'PAT0002', 'P007'),
    ('RDV0006', CURRENT_DATE, '12:30', 30, 'Bilan après malaise',               'planifié', CURRENT_DATE,      'PAT0007', 'P007'),
    ('RDV0007', CURRENT_DATE, '09:00', 30, 'Contrôle d''un grain de beauté',    'honoré',   CURRENT_DATE - 20, 'PAT0008', 'P009'),
    ('RDV0008', CURRENT_DATE, '13:00', 30, 'Eczéma des mains',                  'planifié', CURRENT_DATE - 3,  'PAT0009', 'P009'),
    ('RDV0009', CURRENT_DATE, '11:30', 30, 'Toux persistante',                  'planifié', CURRENT_DATE - 6,  'PAT0010', 'P012');

-- Rendez-vous a venir et passes d'Amina Diallo (espace patient)
INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv, statut_rdv,
                         date_prise_rdv, num_dossier, matricule) VALUES
    ('RDV0010', CURRENT_DATE + 7,  '15:30', 30, 'Résultats du bilan sanguin',   'planifié', CURRENT_DATE - 1,  'PAT0001', 'P001'),
    ('RDV0011', CURRENT_DATE + 21, '09:00', 20, 'Consultation de suivi',        'planifié', CURRENT_DATE,      'PAT0001', 'P007'),
    ('RDV0012', CURRENT_DATE - 7,  '10:00', 30, 'Suivi hypertension',           'honoré',   CURRENT_DATE - 20, 'PAT0001', 'P001'),
    ('RDV0013', CURRENT_DATE - 86, '16:00', 20, 'Renouvellement d''ordonnance', 'honoré',   CURRENT_DATE - 90, 'PAT0001', 'P007');

-- Le reste de la semaine en cours pour le Dr Martin (graphique hebdomadaire).
-- Avant aujourd'hui : honore ; aujourd'hui et apres : planifie.
INSERT INTO RENDEZ_VOUS (num_rdv, date_rdv, heure_rdv, duree_rdv, motif_rdv, statut_rdv,
                         date_prise_rdv, num_dossier, matricule)
SELECT v.num, v.jour, v.heure::time, 30, v.motif,
       CASE WHEN v.jour < CURRENT_DATE THEN 'honoré' ELSE 'planifié' END,
       LEAST(v.jour, CURRENT_DATE) - 7, v.dossier, 'P001'
  FROM (VALUES
    ('RDV0020', date_trunc('week', CURRENT_DATE)::date,     '15:00', 'Suivi après pose de stent', 'PAT0002'),
    ('RDV0021', date_trunc('week', CURRENT_DATE)::date,     '15:30', 'Palpitations',              'PAT0004'),
    ('RDV0022', date_trunc('week', CURRENT_DATE)::date + 1, '15:00', 'Essoufflement',             'PAT0002'),
    ('RDV0023', date_trunc('week', CURRENT_DATE)::date + 1, '15:30', 'Bilan cardiaque',           'PAT0005'),
    ('RDV0024', date_trunc('week', CURRENT_DATE)::date + 1, '16:00', 'Contrôle tension',          'PAT0003'),
    ('RDV0025', date_trunc('week', CURRENT_DATE)::date + 1, '16:30', 'Holter à poser',            'PAT0001'),
    ('RDV0026', date_trunc('week', CURRENT_DATE)::date + 2, '15:00', 'Électrocardiogramme',       'PAT0006'),
    ('RDV0027', date_trunc('week', CURRENT_DATE)::date + 3, '15:30', 'Contrôle tension',          'PAT0001'),
    ('RDV0028', date_trunc('week', CURRENT_DATE)::date + 4, '15:00', 'Bilan cardiaque',           'PAT0004'),
    ('RDV0029', date_trunc('week', CURRENT_DATE)::date + 4, '15:30', 'Suivi hypertension',        'PAT0005')
  ) AS v(num, jour, heure, motif, dossier)
 -- le jour meme est deja decrit plus haut
 WHERE v.jour <> CURRENT_DATE;

-- ---------------------------------------------------------------------
-- 6. Hospitalisations
-- En cours avec lit : HOS0001-0003 (Cardiologie), HOS0008-0011
-- En attente de lit : HOS0004, HOS0005
-- Terminees : HOS0006, HOS0007, HOS0012
-- ---------------------------------------------------------------------

INSERT INTO HOSPITALISATION (num_hospitalisation, date_entree, date_sortie, motif_admission,
                             mode_sortie, num_dossier, code_unite, num_lit) VALUES
    ('HOS0001', CURRENT_DATE - 4,  NULL,              'Pose de stent',                      NULL,       'PAT0002', 'CARDIO', '201-A'),
    ('HOS0002', CURRENT_DATE - 2,  NULL,              'Surveillance post-opératoire',       NULL,       'PAT0004', 'CARDIO', '202-A'),
    ('HOS0003', CURRENT_DATE,      NULL,              'Surveillance du rythme cardiaque',   NULL,       'PAT0003', 'CARDIO', '203-A'),
    ('HOS0004', CURRENT_DATE - 1,  NULL,              'Bilan de chute à domicile',          NULL,       'PAT0006', NULL,     NULL),
    ('HOS0005', CURRENT_DATE,      NULL,              'Malaise avec perte de connaissance', NULL,       'PAT0007', NULL,     NULL),
    ('HOS0006', CURRENT_DATE - 40, CURRENT_DATE - 32, 'Œdème pulmonaire',                   'domicile', 'PAT0002', 'CARDIO', '201-B'),
    ('HOS0007', CURRENT_DATE - 75, CURRENT_DATE - 73, 'Poussée hypertensive',               'domicile', 'PAT0001', 'CARDIO', '202-B'),
    ('HOS0008', CURRENT_DATE - 3,  NULL,              'Pneumopathie',                       NULL,       'PAT0010', 'MEDINT', '101-A'),
    ('HOS0009', CURRENT_DATE - 3,  NULL,              'Prothèse de hanche',                 NULL,       'PAT0013', 'CHIR',   '301-A'),
    ('HOS0010', CURRENT_DATE - 5,  NULL,              'Appendicectomie',                    NULL,       'PAT0014', 'CHIR',   '302-A'),
    ('HOS0011', CURRENT_DATE - 1,  NULL,              'Bronchiolite',                       NULL,       'PAT0011', 'PEDIA',  '101-A'),
    ('HOS0012', CURRENT_DATE - 6,  CURRENT_DATE - 2,  'Fibrillation auriculaire',           'domicile', 'PAT0012', 'CARDIO', '202-B');

-- ---------------------------------------------------------------------
-- 7. Prescriptions
-- ---------------------------------------------------------------------

INSERT INTO PRESCRIPTION (num_prescription, date_prescription, observations_prescription,
                          matricule, num_rdv, num_hospitalisation) VALUES
    ('PRE0001', CURRENT_DATE - 4,  'Surveiller le point de ponction.',         'P001', NULL,      'HOS0001'),
    ('PRE0002', CURRENT_DATE - 2,  NULL,                                       'P001', NULL,      'HOS0002'),
    ('PRE0003', CURRENT_DATE,      'Scope en continu les premières 24 h.',     'P001', NULL,      'HOS0003'),
    ('PRE0004', CURRENT_DATE - 38, NULL,                                       'P001', NULL,      'HOS0006'),
    ('PRE0005', CURRENT_DATE - 7,  'Contrôle de la tension à domicile.',       'P001', 'RDV0012', NULL),
    ('PRE0006', CURRENT_DATE - 86, NULL,                                       'P007', 'RDV0013', NULL),
    ('PRE0007', CURRENT_DATE - 74, NULL,                                       'P001', NULL,      'HOS0007'),
    ('PRE0008', CURRENT_DATE - 3,  NULL,                                       'P007', NULL,      'HOS0008');

INSERT INTO LIGNE_PRESCRIPTION (num_prescription, code_medicament, posologie, duree_traitement, quantite_prescrite) VALUES
    ('PRE0001', 'CLOP75',   '1 comprimé le matin',          30, 30),
    ('PRE0001', 'ATOR40',   '1 comprimé le soir',           30, 30),
    ('PRE0002', 'PARA1000', '1 comprimé toutes les 6 h',     5, 20),
    ('PRE0003', 'BISO25',   '1 comprimé le matin',          14, 14),
    ('PRE0004', 'PARA500',  '1 comprimé 3 fois par jour',    3,  9),
    ('PRE0005', 'AMLO5',    '1 comprimé le matin',          30, 30),
    ('PRE0005', 'PERI4',    '1 comprimé le soir',           30, 30),
    ('PRE0006', 'AMLO5',    '1 comprimé le matin',          60, 60),
    ('PRE0007', 'FURO40',   '1 comprimé le matin',           3,  3),
    ('PRE0008', 'AMOX500',  '2 gélules matin et soir',       7, 28);
