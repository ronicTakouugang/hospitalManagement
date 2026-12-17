-- =====================================================================
-- Systeme de gestion hospitaliere
-- Livrable 4 : modele physique de donnees (MPD) - script de creation
-- TAKOUGANG KUATSE Ronic - Parcours M2 CPI
-- SGBD cible : MySQL 8 / MariaDB 10.2 ou superieur
-- =====================================================================

DROP DATABASE IF EXISTS gestion_hospitaliere;
CREATE DATABASE gestion_hospitaliere
    DEFAULT CHARACTER SET utf8mb4
    DEFAULT COLLATE utf8mb4_unicode_ci;
USE gestion_hospitaliere;

-- ---------------------------------------------------------------------
-- 1. Tables independantes (aucune cle etrangere)
-- ---------------------------------------------------------------------

CREATE TABLE VILLE (
    code_insee   CHAR(5)       NOT NULL,
    nom_ville    VARCHAR(100)  NOT NULL,
    code_postal  CHAR(5)       NOT NULL,
    CONSTRAINT pk_ville PRIMARY KEY (code_insee)
) ENGINE=InnoDB;

CREATE TABLE FONCTION (
    code_fonction     VARCHAR(10)  NOT NULL,
    libelle_fonction  VARCHAR(50)  NOT NULL,
    CONSTRAINT pk_fonction PRIMARY KEY (code_fonction),
    CONSTRAINT uq_fonction_libelle UNIQUE (libelle_fonction),
    CONSTRAINT ck_fonction_libelle CHECK (libelle_fonction IN
        ('médecin', 'infirmier', 'secrétaire médicale',
         'responsable d''unité', 'administrateur'))
) ENGINE=InnoDB;

CREATE TABLE SPECIALITE (
    code_specialite     VARCHAR(10)  NOT NULL,
    libelle_specialite  VARCHAR(80)  NOT NULL,
    CONSTRAINT pk_specialite PRIMARY KEY (code_specialite),
    CONSTRAINT uq_specialite_libelle UNIQUE (libelle_specialite)
) ENGINE=InnoDB;

CREATE TABLE MEDICAMENT (
    code_medicament          VARCHAR(15)   NOT NULL,
    denomination_medicament  VARCHAR(120)  NOT NULL,
    forme_galenique          VARCHAR(20)   NOT NULL,
    dosage_unitaire          VARCHAR(30)   NOT NULL,
    CONSTRAINT pk_medicament PRIMARY KEY (code_medicament),
    CONSTRAINT ck_medicament_forme CHECK (forme_galenique IN
        ('comprimé', 'gélule', 'sirop', 'injectable', 'pommade'))
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. Tables dependant des referentiels
-- ---------------------------------------------------------------------

CREATE TABLE PATIENT (
    num_dossier                VARCHAR(15)   NOT NULL,
    num_secu                   CHAR(15)      NOT NULL,
    nom_patient                VARCHAR(50)   NOT NULL,
    prenom_patient             VARCHAR(50)   NOT NULL,
    date_naissance             DATE          NOT NULL,
    sexe                       CHAR(1)       NOT NULL,
    numero_voie                VARCHAR(10)   NOT NULL,
    libelle_voie               VARCHAR(100)  NOT NULL,
    telephone_patient          VARCHAR(20)   NOT NULL,
    email_patient              VARCHAR(100)  NULL,
    date_creation_dossier      DATE          NOT NULL,
    nom_contact_urgence        VARCHAR(100)  NULL,
    telephone_contact_urgence  VARCHAR(20)   NULL,
    mot_de_passe               VARCHAR(255)  NULL,
    compte_actif               BOOLEAN       NOT NULL DEFAULT FALSE,
    code_insee                 CHAR(5)       NOT NULL,
    CONSTRAINT pk_patient PRIMARY KEY (num_dossier),
    CONSTRAINT uq_patient_secu UNIQUE (num_secu),
    CONSTRAINT uq_patient_email UNIQUE (email_patient),
    CONSTRAINT ck_patient_compte CHECK (compte_actif = FALSE
        OR (email_patient IS NOT NULL AND mot_de_passe IS NOT NULL)),
    CONSTRAINT ck_patient_sexe CHECK (sexe IN ('M', 'F')),
    CONSTRAINT fk_patient_ville FOREIGN KEY (code_insee)
        REFERENCES VILLE (code_insee)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- UNITE est creee sans la cle etrangere vers PERSONNEL : les deux tables
-- se referencent mutuellement, la contrainte est ajoutee en section 4.
CREATE TABLE UNITE (
    code_unite             VARCHAR(10)  NOT NULL,
    libelle_unite          VARCHAR(80)  NOT NULL,
    batiment               VARCHAR(30)  NOT NULL,
    etage                  SMALLINT     NOT NULL,
    telephone_unite        VARCHAR(20)  NULL,
    matricule_responsable  VARCHAR(10)  NOT NULL,
    CONSTRAINT pk_unite PRIMARY KEY (code_unite),
    CONSTRAINT uq_unite_responsable UNIQUE (matricule_responsable)
) ENGINE=InnoDB;

CREATE TABLE PERSONNEL (
    matricule                 VARCHAR(10)   NOT NULL,
    nom_personnel             VARCHAR(50)   NOT NULL,
    prenom_personnel          VARCHAR(50)   NOT NULL,
    date_naissance_personnel  DATE          NOT NULL,
    date_embauche             DATE          NOT NULL,
    telephone_pro             VARCHAR(20)   NULL,
    email_pro                 VARCHAR(100)  NOT NULL,
    mot_de_passe              VARCHAR(255)  NOT NULL,
    compte_actif              BOOLEAN       NOT NULL DEFAULT TRUE,
    code_fonction             VARCHAR(10)   NOT NULL,
    code_specialite           VARCHAR(10)   NULL,
    code_unite                VARCHAR(10)   NULL,
    CONSTRAINT pk_personnel PRIMARY KEY (matricule),
    CONSTRAINT uq_personnel_email UNIQUE (email_pro),
    CONSTRAINT ck_personnel_embauche
        CHECK (date_embauche > date_naissance_personnel),
    CONSTRAINT fk_personnel_fonction FOREIGN KEY (code_fonction)
        REFERENCES FONCTION (code_fonction)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_personnel_specialite FOREIGN KEY (code_specialite)
        REFERENCES SPECIALITE (code_specialite)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_personnel_unite FOREIGN KEY (code_unite)
        REFERENCES UNITE (code_unite)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. Tables du parcours de soin
-- ---------------------------------------------------------------------

CREATE TABLE LIT (
    code_unite        VARCHAR(10)  NOT NULL,
    num_lit           VARCHAR(10)  NOT NULL,
    type_lit          VARCHAR(20)  NOT NULL,
    num_chambre       VARCHAR(10)  NOT NULL,
    lit_hors_service  BOOLEAN      NOT NULL DEFAULT FALSE,
    CONSTRAINT pk_lit PRIMARY KEY (code_unite, num_lit),
    CONSTRAINT ck_lit_type CHECK (type_lit IN
        ('standard', 'soins continus', 'isolement')),
    CONSTRAINT fk_lit_unite FOREIGN KEY (code_unite)
        REFERENCES UNITE (code_unite)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE RENDEZ_VOUS (
    num_rdv         VARCHAR(15)   NOT NULL,
    date_rdv        DATE          NOT NULL,
    heure_rdv       TIME          NOT NULL,
    duree_rdv       SMALLINT      NOT NULL,
    motif_rdv       VARCHAR(255)  NOT NULL,
    statut_rdv      VARCHAR(15)   NOT NULL DEFAULT 'planifié',
    date_prise_rdv  DATE          NOT NULL,
    num_dossier     VARCHAR(15)   NOT NULL,
    matricule       VARCHAR(10)   NOT NULL,
    CONSTRAINT pk_rendez_vous PRIMARY KEY (num_rdv),
    CONSTRAINT ck_rdv_duree CHECK (duree_rdv > 0),
    CONSTRAINT ck_rdv_statut CHECK (statut_rdv IN
        ('planifié', 'honoré', 'annulé')),
    CONSTRAINT ck_rdv_prise CHECK (date_prise_rdv <= date_rdv),
    -- RG4 : un medecin n'a pas deux rendez-vous au meme creneau
    CONSTRAINT uq_rdv_creneau UNIQUE (matricule, date_rdv, heure_rdv),
    CONSTRAINT fk_rdv_patient FOREIGN KEY (num_dossier)
        REFERENCES PATIENT (num_dossier)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_rdv_personnel FOREIGN KEY (matricule)
        REFERENCES PERSONNEL (matricule)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE HOSPITALISATION (
    num_hospitalisation  VARCHAR(15)   NOT NULL,
    date_entree          DATE          NOT NULL,
    date_sortie          DATE          NULL,
    motif_admission      VARCHAR(255)  NOT NULL,
    mode_sortie          VARCHAR(30)   NULL,
    num_dossier          VARCHAR(15)   NOT NULL,
    code_unite           VARCHAR(10)   NULL,
    num_lit              VARCHAR(10)   NULL,
    CONSTRAINT pk_hospitalisation PRIMARY KEY (num_hospitalisation),
    CONSTRAINT ck_hosp_dates CHECK (date_sortie IS NULL
                                 OR date_sortie >= date_entree),
    CONSTRAINT ck_hosp_mode CHECK (mode_sortie IS NULL
                                OR mode_sortie IN
        ('domicile', 'transfert', 'autre établissement')),
    -- une date de sortie et un mode de sortie vont ensemble
    -- RG15 : le lit est affecte apres l'admission, les deux colonnes de la
    -- cle composee doivent etre renseignees ensemble ou pas du tout
    CONSTRAINT ck_hosp_lit_complet CHECK (
        (code_unite IS NULL AND num_lit IS NULL)
     OR (code_unite IS NOT NULL AND num_lit IS NOT NULL)),
    CONSTRAINT ck_hosp_sortie CHECK (
        (date_sortie IS NULL AND mode_sortie IS NULL)
     OR (date_sortie IS NOT NULL AND mode_sortie IS NOT NULL)),
    CONSTRAINT fk_hosp_patient FOREIGN KEY (num_dossier)
        REFERENCES PATIENT (num_dossier)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_hosp_lit FOREIGN KEY (code_unite, num_lit)
        REFERENCES LIT (code_unite, num_lit)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE PRESCRIPTION (
    num_prescription           VARCHAR(15)  NOT NULL,
    date_prescription          DATE         NOT NULL,
    observations_prescription  TEXT         NULL,
    matricule                  VARCHAR(10)  NOT NULL,
    num_rdv                    VARCHAR(15)  NULL,
    num_hospitalisation        VARCHAR(15)  NULL,
    CONSTRAINT pk_prescription PRIMARY KEY (num_prescription),
    -- RG8 : une prescription suit un rendez-vous OU une hospitalisation
    CONSTRAINT ck_prescription_exclusion CHECK (
        (num_rdv IS NOT NULL AND num_hospitalisation IS NULL)
     OR (num_rdv IS NULL AND num_hospitalisation IS NOT NULL)),
    CONSTRAINT fk_prescription_personnel FOREIGN KEY (matricule)
        REFERENCES PERSONNEL (matricule)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_prescription_rdv FOREIGN KEY (num_rdv)
        REFERENCES RENDEZ_VOUS (num_rdv)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_prescription_hosp FOREIGN KEY (num_hospitalisation)
        REFERENCES HOSPITALISATION (num_hospitalisation)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE LIGNE_PRESCRIPTION (
    num_prescription    VARCHAR(15)   NOT NULL,
    code_medicament     VARCHAR(15)   NOT NULL,
    posologie           VARCHAR(100)  NOT NULL,
    duree_traitement    SMALLINT      NOT NULL,
    quantite_prescrite  SMALLINT      NOT NULL,
    CONSTRAINT pk_ligne_prescription
        PRIMARY KEY (num_prescription, code_medicament),
    CONSTRAINT ck_ligne_duree CHECK (duree_traitement > 0),
    CONSTRAINT ck_ligne_quantite CHECK (quantite_prescrite > 0),
    CONSTRAINT fk_ligne_prescription FOREIGN KEY (num_prescription)
        REFERENCES PRESCRIPTION (num_prescription)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_ligne_medicament FOREIGN KEY (code_medicament)
        REFERENCES MEDICAMENT (code_medicament)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. Cle etrangere differee : UNITE -> PERSONNEL
-- Les deux tables se referencent, la contrainte ne peut pas etre posee
-- a la creation sans provoquer une erreur de dependance.
-- ---------------------------------------------------------------------

ALTER TABLE UNITE
    ADD CONSTRAINT fk_unite_responsable FOREIGN KEY (matricule_responsable)
        REFERENCES PERSONNEL (matricule)
        ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------
-- 5. Index de confort sur les cles etrangeres les plus interrogees
-- ---------------------------------------------------------------------

CREATE INDEX idx_rdv_patient   ON RENDEZ_VOUS (num_dossier);
CREATE INDEX idx_hosp_patient  ON HOSPITALISATION (num_dossier);
CREATE INDEX idx_hosp_lit      ON HOSPITALISATION (code_unite, num_lit);
CREATE INDEX idx_presc_auteur  ON PRESCRIPTION (matricule);
