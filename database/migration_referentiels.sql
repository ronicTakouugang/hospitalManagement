-- =====================================================================
-- Évolution du schéma : état actif des listes de référence
--
-- Le schéma rendu (gestion_hospitaliere.sql / schema_postgres.sql) n'a pas
-- de colonne pour retirer une entrée des listes de saisie sans la
-- supprimer. La suppression est exclue : les clés étrangères sont en
-- ON DELETE RESTRICT et l'historique (ordonnances, adresses, personnel)
-- doit rester lisible. Ce fichier ajoute donc une colonne par table,
-- sans toucher au livrable : il est appliqué APRÈS le schéma et le jeu
-- d'essai (server/scripts/charger-sql.js).
--
-- Même convention que PERSONNEL.compte_actif : BOOLEAN NOT NULL, et
-- DEFAULT TRUE pour que les lignes existantes restent proposées.
-- =====================================================================

ALTER TABLE FONCTION   ADD COLUMN actif_fonction   BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE SPECIALITE ADD COLUMN actif_specialite BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE MEDICAMENT ADD COLUMN actif_medicament BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE VILLE      ADD COLUMN actif_ville      BOOLEAN NOT NULL DEFAULT TRUE;

-- ---------------------------------------------------------------------
-- Données de démonstration : quelques entrées désactivées, dont une déjà
-- utilisée (elle doit rester affichée là où elle est référencée).
-- ---------------------------------------------------------------------
UPDATE MEDICAMENT SET actif_medicament = FALSE WHERE code_medicament IN ('HEPA5000', 'FURO40');
UPDATE VILLE      SET actif_ville      = FALSE WHERE code_insee IN ('2A004', '97411');
