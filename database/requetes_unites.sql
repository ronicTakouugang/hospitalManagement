-- =====================================================================
-- Unités et lits (administrateur) : requêtes de l'écran.
-- Code : server/src/routes/unites.js (mêmes textes SQL) et
--        server/src/lits.js (mise hors service, partagée avec le
--        tableau de bord du responsable d'unité).
-- Les valeurs passent toujours en paramètres ($1, $2…).
-- Aucune table ni colonne n'est ajoutée. Aucun DELETE : ni unité ni lit
-- ne se suppriment (clés étrangères en RESTRICT, historique des séjours).
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Compteurs d'occupation : UNE requête groupée pour toutes les unités
-- (liste de gauche) ; la même, filtrée par $1, pour l'unité ouverte.
--
-- Étape 1 (CTE etat_lit) : l'état de chaque lit, calculé une seule fois.
--   « Occupé » n'est pas une colonne : c'est un séjour sans date de
--   sortie sur ce lit. EXISTS plutôt qu'une jointure : si deux séjours
--   ouverts visaient par erreur le même lit (rien ne l'interdit dans le
--   schéma, voir le manque 4), le lit compte quand même une fois.
-- Étape 2 : comptage par unité avec FILTER.
--   - un lit hors service compte en « hors service », jamais en
--     « occupé » ni en « libre » : lits = occupés + libres + hors service ;
--   - chambres = nombre de num_chambre distincts (la colonne existe dans
--     LIT ; il n'y a pas de table CHAMBRE) ;
--   - LEFT JOIN : une unité sans lit apparaît avec des zéros.
-- GROUP BY sur les deux clés primaires : PostgreSQL accepte alors les
-- autres colonnes de UNITE et de PERSONNEL sans les regrouper.
-- ---------------------------------------------------------------------
WITH etat_lit AS (
  SELECT l.code_unite, l.num_lit, l.num_chambre, l.lit_hors_service,
         EXISTS (SELECT 1 FROM HOSPITALISATION h
                  WHERE h.code_unite = l.code_unite AND h.num_lit = l.num_lit
                    AND h.date_sortie IS NULL) AS occupe
    FROM LIT l
)
SELECT u.code_unite            AS code,
       u.libelle_unite         AS libelle,
       u.batiment,
       u.etage,
       u.telephone_unite       AS telephone,
       u.matricule_responsable AS "matriculeResponsable",
       pe.prenom_personnel     AS "prenomResponsable",
       pe.nom_personnel        AS "nomResponsable",
       COUNT(e.num_lit)::int                                                    AS lits,
       (COUNT(*) FILTER (WHERE e.occupe AND NOT e.lit_hors_service))::int     AS occupes,
       (COUNT(*) FILTER (WHERE NOT e.occupe AND NOT e.lit_hors_service))::int AS libres,
       (COUNT(*) FILTER (WHERE e.lit_hors_service))::int                      AS "horsService",
       COUNT(DISTINCT e.num_chambre)::int                                       AS chambres
  FROM UNITE u
  JOIN PERSONNEL pe    ON pe.matricule = u.matricule_responsable
  LEFT JOIN etat_lit e ON e.code_unite = u.code_unite
 WHERE ($1::varchar IS NULL OR u.code_unite = $1)   -- NULL = toutes les unités
 GROUP BY u.code_unite, pe.matricule
 ORDER BY u.libelle_unite;

-- Résultat sur le jeu d'essai (lits / occupés / libres / hors service / chambres) :
--   CARDIO 6 / 3 / 2 / 1 / 3   CHIR 8 / 2 / 6 / 0 / 4
--   MEDINT 4 / 1 / 2 / 1 / 3   PEDIA 6 / 1 / 5 / 0 / 3
-- Plan relevé (PostgreSQL 18) : les lits sont lus par la clé pk_lit
-- (code_unite, num_lit) pour chaque unité ; le EXISTS peut s'appuyer
-- sur idx_hosp_lit (code_unite, num_lit). Avec 12 séjours, PostgreSQL
-- préfère lire HOSPITALISATION en entier, une seule fois.


-- ---------------------------------------------------------------------
-- 2. Lits de l'unité ouverte, avec l'occupant du séjour en cours
-- LATERAL … LIMIT 1 : au plus un occupant par ligne, même si les données
-- étaient incohérentes (deux séjours ouverts).
-- ---------------------------------------------------------------------
SELECT l.num_lit          AS numero,
       l.num_chambre      AS chambre,
       l.type_lit         AS type,
       l.lit_hors_service AS "horsService",
       s.sejour, s.prenom, s.nom
  FROM LIT l
  LEFT JOIN LATERAL (
        SELECT h.num_hospitalisation AS sejour, p.prenom_patient AS prenom, p.nom_patient AS nom
          FROM HOSPITALISATION h
          JOIN PATIENT p ON p.num_dossier = h.num_dossier
         WHERE h.code_unite = l.code_unite AND h.num_lit = l.num_lit
           AND h.date_sortie IS NULL
         ORDER BY h.date_entree DESC
         LIMIT 1) s ON TRUE
 WHERE l.code_unite = $1
 ORDER BY l.num_chambre, l.num_lit;


-- ---------------------------------------------------------------------
-- 3. Responsables désignables (changer de responsable, créer une unité)
-- $1 = 'responsable d''unité'. Le schéma ne peut pas imposer la fonction
-- du responsable (contrainte entre deux tables) : c'est le serveur qui la
-- vérifie, ici pour la liste et de nouveau dans la transaction.
-- NOT EXISTS : uq_unite_responsable interdit de diriger deux unités.
-- ---------------------------------------------------------------------
SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
       ua.libelle_unite AS "uniteActuelle"
  FROM PERSONNEL pe
  JOIN FONCTION f    ON f.code_fonction = pe.code_fonction
  LEFT JOIN UNITE ua ON ua.code_unite = pe.code_unite
 WHERE f.libelle_fonction = $1
   AND pe.compte_actif
   AND NOT EXISTS (SELECT 1 FROM UNITE u WHERE u.matricule_responsable = pe.matricule)
 ORDER BY pe.nom_personnel, pe.prenom_personnel;


-- ---------------------------------------------------------------------
-- 4. Changer de responsable (une transaction)
-- On remplace, on ne vide jamais : matricule_responsable est NOT NULL.
-- ---------------------------------------------------------------------
BEGIN;
-- a. verrouiller l'unité (deux changements simultanés se suivent)
SELECT libelle_unite, matricule_responsable FROM UNITE WHERE code_unite = $1 FOR UPDATE;
-- b. vérifier le candidat : fonction, compte actif ; verrouiller sa ligne
SELECT pe.matricule, f.libelle_fonction, pe.compte_actif
  FROM PERSONNEL pe JOIN FONCTION f ON f.code_fonction = pe.code_fonction
 WHERE pe.matricule = $2
   FOR UPDATE OF pe;
--    … et qu'il ne dirige aucune autre unité
SELECT libelle_unite FROM UNITE WHERE matricule_responsable = $2;
-- c. désigner, puis rattacher (l'ancien responsable reste dans l'unité)
UPDATE UNITE     SET matricule_responsable = $2 WHERE code_unite = $1;
UPDATE PERSONNEL SET code_unite = $1            WHERE matricule  = $2;
COMMIT;


-- ---------------------------------------------------------------------
-- 5. Créer une unité : l'ordre imposé par les clés croisées
-- UNITE.matricule_responsable -> PERSONNEL (obligatoire)
-- PERSONNEL.code_unite        -> UNITE     (facultatif)
--   1. le responsable existe déjà, sans unité (jeu_essai_unites.sql : P013) ;
--   2. l'unité le désigne ;
--   3. on le rattache.
-- Mêmes vérifications que 4.b avant l'INSERT ; libellé déjà pris refusé
-- (aucune contrainte UNIQUE dans le schéma, voir le manque 6).
-- ---------------------------------------------------------------------
BEGIN;
INSERT INTO UNITE (code_unite, libelle_unite, batiment, etage, telephone_unite, matricule_responsable)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (code_unite) DO NOTHING          -- 0 ligne = code déjà pris (409)
RETURNING code_unite;
UPDATE PERSONNEL SET code_unite = $1 WHERE matricule = $6;
COMMIT;


-- ---------------------------------------------------------------------
-- 6. Modifier une unité (le code, clé primaire, ne change pas)
-- ---------------------------------------------------------------------
UPDATE UNITE SET libelle_unite = $2, batiment = $3, etage = $4, telephone_unite = $5
 WHERE code_unite = $1
RETURNING code_unite;


-- ---------------------------------------------------------------------
-- 7. Ajouter un lit : numéro unique dans l'unité
-- C'est la clé primaire (code_unite, num_lit). ON CONFLICT la vérifie au
-- moment de l'écriture : 0 ligne = numéro déjà pris (409), sans course
-- possible entre deux administrateurs. Le même numéro peut exister dans
-- une autre unité (PEDIA et MEDINT ont chacune un 101-A).
-- Le serveur exige aussi que le numéro commence par la chambre (203-C
-- dans la chambre 203), pour que num_lit et num_chambre restent d'accord.
-- ---------------------------------------------------------------------
INSERT INTO LIT (code_unite, num_lit, type_lit, num_chambre, lit_hors_service)
VALUES ($1, $2, $3, $4, $5)                  -- $5 = NOT « disponible tout de suite »
ON CONFLICT (code_unite, num_lit) DO NOTHING
RETURNING num_lit;


-- ---------------------------------------------------------------------
-- 8. Mettre hors service / remettre en service
-- La condition « pas occupé » est dans le WHERE : vérifiée au moment même
-- de l'écriture. 0 ligne : lit occupé (409) ou inexistant (404, vérifié
-- ensuite). Remettre en service ($3 = FALSE) n'a pas de condition.
-- Un lit hors service n'est plus proposé à l'affectation : la requête de
-- placement (routes/actions.js) exige NOT lit_hors_service.
-- ---------------------------------------------------------------------
UPDATE LIT l SET lit_hors_service = $3
 WHERE l.code_unite = $1 AND l.num_lit = $2
   AND ($3 = FALSE OR NOT EXISTS (
         SELECT 1 FROM HOSPITALISATION h
          WHERE h.code_unite = l.code_unite AND h.num_lit = l.num_lit
            AND h.date_sortie IS NULL));


-- =====================================================================
-- Manques du schéma constatés pour cet écran (rien n'a été créé)
-- =====================================================================
-- 1. Pas de table CHAMBRE, mais LIT a une colonne num_chambre. Les
--    chambres se comptent donc sur cette colonne, pas en découpant le
--    numéro du lit. Pour que les deux ne divergent pas, le serveur exige
--    que le numéro commence par la chambre. Une chambre n'existe que si
--    elle a au moins un lit (pas de capacité, pas de chambre vide).
-- 2. type_lit est obligatoire (standard, soins continus, isolement) mais
--    absent de la maquette : le formulaire d'ajout a un champ de plus.
-- 3. La fonction du responsable n'est pas garantie par le schéma : une
--    contrainte CHECK ne peut pas lire FONCTION. Vérifiée par le serveur.
-- 4. Rien n'empêche deux séjours en cours sur le même lit, ni un séjour
--    en cours sur un lit hors service (pas d'index unique partiel
--    « date_sortie IS NULL »). Les requêtes s'en protègent (EXISTS,
--    LIMIT 1) et les écritures le vérifient dans le WHERE.
-- 5. Rien ne lie PERSONNEL.code_unite du responsable à l'unité qu'il
--    dirige : après un changement, l'ancien responsable reste rattaché à
--    l'unité, avec la fonction « responsable d'unité », sans la diriger.
-- 6. libelle_unite n'est pas unique : deux unités « Cardiologie » seraient
--    acceptées par la base. Le serveur refuse le doublon (sans tenir
--    compte des majuscules).
-- 7. Pas de date ni d'auteur sur la mise hors service : on ne sait ni
--    depuis quand ni par qui un lit est hors service, ni pourquoi.
-- 8. Pas d'état « active / fermée » pour une unité : une unité qu'on
--    n'utilise plus reste dans la liste, vidée de ses lits.
-- 9. Le jeu d'essai n'avait aucun responsable libre (les quatre dirigent
--    déjà une unité, et uq_unite_responsable interdit d'en diriger deux) :
--    database/jeu_essai_unites.sql ajoute P013, sans unité.
