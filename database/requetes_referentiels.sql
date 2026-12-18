-- =====================================================================
-- Référentiels : requêtes de l'écran (FONCTION, SPECIALITE, MEDICAMENT,
-- VILLE). Un seul routeur générique les construit à partir de
-- commun/referentiels.js : ci-dessous, la forme exacte pour MEDICAMENT,
-- puis ce qui change d'une table à l'autre.
-- Code : server/src/routes/referentiels.js.
-- Prérequis : database/migration_referentiels.sql (colonnes actif_*).
-- Les valeurs passent toujours en paramètres ($1, $2…) ; seuls les noms
-- de colonnes écrits dans la configuration entrent dans le texte SQL, et
-- le tri n'accepte qu'une colonne déclarée « triable ».
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Navigation : taille de chaque liste et nombre d'entrées désactivées
-- Une seule requête pour les quatre (UNION ALL), comptes exacts.
-- ---------------------------------------------------------------------
SELECT 'fonctions' AS id, COUNT(*)::int AS total,
       (COUNT(*) FILTER (WHERE NOT actif_fonction))::int AS desactives FROM FONCTION
UNION ALL
SELECT 'specialites', COUNT(*)::int,
       (COUNT(*) FILTER (WHERE NOT actif_specialite))::int FROM SPECIALITE
UNION ALL
SELECT 'medicaments', COUNT(*)::int,
       (COUNT(*) FILTER (WHERE NOT actif_medicament))::int FROM MEDICAMENT
UNION ALL
SELECT 'villes', COUNT(*)::int,
       (COUNT(*) FILTER (WHERE NOT actif_ville))::int FROM VILLE;


-- ---------------------------------------------------------------------
-- 2. Une page de la liste (exemple : MEDICAMENT, recherche « para »,
--    filtre « Actifs », tri par libellé croissant, page 2 de 8 lignes)
-- ---------------------------------------------------------------------

-- 2a. Nombre de lignes après filtres : sert à la pagination
-- (« 9 à 16 sur 86 ») et à ramener une page trop loin sur la dernière.
-- Recherche sans accents ni casse, sur le libellé seulement ; les
-- caractères % et _ saisis sont échappés côté serveur.
-- $1 : texte saisi
SELECT COUNT(*)::int AS total
  FROM MEDICAMENT
 WHERE translate(lower(denomination_medicament || ' ' || dosage_unitaire),
                 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco')
       LIKE '%' || translate(lower($1), 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco') || '%'
   AND actif_medicament;                        -- « Actifs »
                                                -- « Désactivés » : NOT actif_medicament
                                                -- « Tous » : pas de condition

-- 2b. La page elle-même : jamais la table entière.
-- Tri stable : à libellé égal, le code départage, sinon une même ligne
-- pourrait apparaître sur deux pages consécutives.
-- $1 : texte saisi · $2 : décalage = (page - 1) × 8
SELECT code_medicament                                     AS code,
       actif_medicament                                    AS actif,
       denomination_medicament || ' ' || dosage_unitaire   AS libelle,
       forme_galenique                                     AS forme,
       denomination_medicament                             AS denomination,
       dosage_unitaire                                     AS dosage
  FROM MEDICAMENT
 WHERE translate(lower(denomination_medicament || ' ' || dosage_unitaire),
                 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco')
       LIKE '%' || translate(lower($1), 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco') || '%'
   AND actif_medicament
 ORDER BY denomination_medicament || ' ' || dosage_unitaire ASC, code_medicament ASC
 LIMIT 8 OFFSET $2;

-- 2c. Sous-titre « 86 références · 3 désactivées » : toute la table,
-- indépendamment de la recherche.
SELECT COUNT(*)::int AS total,
       (COUNT(*) FILTER (WHERE NOT actif_medicament))::int AS desactives
  FROM MEDICAMENT;

-- Ce qui change pour les autres listes :
--   FONCTION   : libellé = libelle_fonction ; colonnes code, libellé
--   SPECIALITE : libellé = libelle_specialite ; colonnes code, libellé
--   VILLE      : libellé = nom_ville ; colonnes code INSEE, commune,
--                code postal. La clé est code_insee : le code postal n'est
--                qu'une colonne affichée et triable, jamais un identifiant
--                (Saint-Denis 93066 et Saint-Denis 97411 le montrent).


-- ---------------------------------------------------------------------
-- 3. Panneau : une entrée et le nombre de fois où elle sert déjà
-- Le compte vient d'une requête, pas d'une estimation.
-- $1 : code
-- ---------------------------------------------------------------------
SELECT code_medicament AS code, actif_medicament AS actif,
       denomination_medicament || ' ' || dosage_unitaire AS libelle,
       forme_galenique AS forme, denomination_medicament AS denomination,
       dosage_unitaire AS dosage
  FROM MEDICAMENT
 WHERE code_medicament = $1;

-- Utilisations, selon la liste :
SELECT COUNT(DISTINCT num_prescription)::int AS n   -- ordonnances, pas lignes
  FROM LIGNE_PRESCRIPTION WHERE code_medicament = $1;
SELECT COUNT(*)::int AS n FROM PERSONNEL WHERE code_fonction   = $1;  -- FONCTION
SELECT COUNT(*)::int AS n FROM PERSONNEL WHERE code_specialite = $1;  -- SPECIALITE
SELECT COUNT(*)::int AS n FROM PATIENT   WHERE code_insee      = $1;  -- VILLE


-- ---------------------------------------------------------------------
-- 4. Ajout (dans une transaction)
-- ---------------------------------------------------------------------

-- 4a. Code attribué par le serveur (SPECIALITE, MEDICAMENT), sur le
-- modèle du jeu d'essai : CARD, PNEU… ; PARA500, AMOX500…
-- On lit les codes qui commencent pareil, puis on prend le premier libre
-- (IBUP400, sinon IBUP4002…). Deux ajouts simultanés sur le même code :
-- pk_medicament refuse le second, le serveur recommence (3 essais).
-- $1 : base du code (ex. « IBUP400 »)
SELECT code_medicament AS c FROM MEDICAMENT WHERE code_medicament LIKE $1 || '%';

-- 4b. Insertion. VILLE : le code INSEE est SAISI (code officiel), jamais
-- généré ; un doublon tombe sur pk_ville → « Une commune porte déjà ce
-- code INSEE. »  SPECIALITE : uq_specialite_libelle → « existe déjà ».
-- FONCTION : pas d'ajout (voir écart 2).
-- $1 : code · $2 : dénomination · $3 : dosage · $4 : forme · $5 : actif
INSERT INTO MEDICAMENT (code_medicament, denomination_medicament, dosage_unitaire,
                        forme_galenique, actif_medicament)
VALUES ($1, $2, $3, $4, $5);


-- ---------------------------------------------------------------------
-- 5. Modification : champs modifiables et état actif. Le code ne change
-- jamais (il est la clé, et les clés étrangères sont en ON UPDATE CASCADE :
-- le changer réécrirait l'historique). Aucune ligne touchée → 404.
-- $1 : code · $2 : dénomination · $3 : dosage · $4 : forme · $5 : actif
-- ---------------------------------------------------------------------
UPDATE MEDICAMENT
   SET denomination_medicament = $2, dosage_unitaire = $3,
       forme_galenique = $4, actif_medicament = $5
 WHERE code_medicament = $1;

-- FONCTION : seul l'état bouge.
UPDATE FONCTION SET actif_fonction = $2 WHERE code_fonction = $1;


-- ---------------------------------------------------------------------
-- 6. Pas de suppression. Aucune route DELETE n'existe. Les clés
-- étrangères (PERSONNEL, PATIENT, LIGNE_PRESCRIPTION) sont en
-- ON DELETE RESTRICT : la base refuserait de toute façon une entrée
-- utilisée, et l'historique doit rester lisible.
-- ---------------------------------------------------------------------


-- =====================================================================
-- 7. Effet d'une désactivation sur les listes de saisie
-- Une entrée inactive disparaît des propositions, mais reste affichée
-- partout où elle est déjà référencée (aucune requête de lecture du
-- dossier, de l'ordonnance ou des tableaux de bord ne filtre sur actif_*).
-- =====================================================================

-- 7a. Prescription : autocomplétion des médicaments (routes/ordonnances.js)
SELECT code_medicament, denomination_medicament, dosage_unitaire, forme_galenique
  FROM MEDICAMENT
 WHERE actif_medicament
   AND (translate(lower(denomination_medicament || ' ' || dosage_unitaire),
                  'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco')
          LIKE '%' || translate(lower($1), 'àâäéèêëîïôöùûüçœ', 'aaaeeeeiioouuuco') || '%'
        OR lower(code_medicament) LIKE lower($1) || '%')
 ORDER BY denomination_medicament, dosage_unitaire
 LIMIT 8;

-- 7b. Prescription : la transaction refuse aussi un médicament désactivé
-- entre l'ouverture de l'écran et l'enregistrement (server/src/ordonnance.js).
-- $1 : codes des lignes
SELECT denomination_medicament || ' ' || dosage_unitaire AS libelle
  FROM MEDICAMENT
 WHERE code_medicament = ANY($1::varchar[]) AND NOT actif_medicament;

-- 7c. Fiche patient : autocomplétion des communes (routes/patients.js)
SELECT code_insee, nom_ville, code_postal
  FROM VILLE
 WHERE actif_ville
   AND (translate(lower(nom_ville), 'àâäéèêëîïôöùûüç-', 'aaaeeeeiioouuuc ')
          LIKE translate(lower($1), 'àâäéèêëîïôöùûüç-', 'aaaeeeeiioouuuc ') || '%'
        OR code_postal LIKE $1 || '%')
 ORDER BY nom_ville, code_postal
 LIMIT 8;

-- 7d. Fiche patient : à l'enregistrement, une commune désactivée n'est
-- acceptée que si c'est déjà celle du patient (il garde son adresse).
-- $1 : code INSEE choisi · $2 : dossier (NULL à la création)
SELECT 1 FROM VILLE v
 WHERE v.code_insee = $1
   AND (v.actif_ville OR EXISTS (SELECT 1 FROM PATIENT p
                                  WHERE p.num_dossier = $2 AND p.code_insee = v.code_insee));

-- 7e. Prise de rendez-vous : spécialités proposées (routes/rendezVous.js)
SELECT s.code_specialite, s.libelle_specialite, COUNT(*) AS medecins
  FROM SPECIALITE s
  JOIN PERSONNEL p ON p.code_specialite = s.code_specialite
  JOIN FONCTION f  ON f.code_fonction   = p.code_fonction
 WHERE f.libelle_fonction = 'médecin' AND p.compte_actif
   AND s.actif_specialite
 GROUP BY s.code_specialite, s.libelle_specialite
 ORDER BY s.libelle_specialite;


-- =====================================================================
-- Endroits où le schéma a manqué
-- =====================================================================
-- 1. Aucune colonne d'état sur les quatre tables : impossible de retirer
--    une entrée des listes sans la supprimer. Ajoutée À PART du livrable
--    (migration_referentiels.sql, validée avec toi) : actif_fonction,
--    actif_specialite, actif_medicament, actif_ville.
-- 2. FONCTION : ck_fonction_libelle n'accepte que cinq libellés, tous
--    présents et uniques. Ni ajout ni renommage possibles : l'écran
--    n'offre que l'interrupteur, et le dit.
-- 3. MEDICAMENT : ck_medicament_forme limite la forme à cinq valeurs.
--    « Comprimé effervescent » (maquette) serait refusé : la forme est
--    une liste fermée dans le formulaire.
-- 4. MEDICAMENT : le « libellé » de la maquette (Paracétamol 1 g) est en
--    deux colonnes, denomination_medicament et dosage_unitaire. Le tableau
--    les affiche ensemble ; le formulaire a deux champs.
-- 5. Aucune règle de codification : codes générés sur le modèle du jeu
--    d'essai (CARD, PARA500), pas au format M-0042 de la maquette.
-- 6. Aucune table ne référence FONCTION en saisie pour l'instant (pas
--    d'écran de création du personnel) : sa désactivation n'a donc pas
--    encore d'effet visible.
-- 7. Désactiver une spécialité ne touche pas les médecins qui l'exercent :
--    ils restent réservables par l'agenda de la secrétaire, mais la
--    spécialité disparaît de la première étape de la prise de rendez-vous.
-- 8. VILLE n'a ni département ni pays : le département est déduit du code
--    INSEE (déjà le cas pour la fiche patient).
-- 9. Le jeu d'essai compte 32 communes, pas « plusieurs centaines » :
--    la pagination serveur est en place mais se voit sur 4 pages.
