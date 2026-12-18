import { Router } from 'express';
import { pool, premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { MESSAGES_BASCULE, basculerHorsService } from '../lits.js';
import { FONCTION_RESPONSABLE, validerLit, validerUnite } from '../../../commun/unites.js';

// Unités de soins et lits (administrateur). Requêtes commentées dans
// database/requetes_unites.sql.
// Aucune route de suppression, ni pour les unités ni pour les lits : les
// clés étrangères sont en RESTRICT et l'historique des séjours doit rester
// lisible. Une unité qu'on n'utilise plus se vide de ses lits (mise hors
// service).

const routeur = Router();
routeur.use('/unites', exigerRole('administrateur'));

class Refus extends Error {
  constructor(statut, message, erreurs = null) {
    super(message);
    this.statut = statut;
    this.erreurs = erreurs;
  }
}

function repondreRefus(res, err, next) {
  if (err instanceof Refus) return res.status(err.statut).json({ message: err.message, erreurs: err.erreurs });
  return next(err);
}

// ---------------------------------------------------------------------
// Compteurs d'occupation : UNE requête groupée pour toutes les unités.
// L'état de chaque lit est calculé une fois (CTE), puis compté par unité.
// « Occupé » = un séjour sans date de sortie sur ce lit (EXISTS : un lit
// compte une fois même si deux séjours ouverts le visaient par erreur).
// Un lit hors service compte comme hors service, jamais comme occupé.
// ---------------------------------------------------------------------
const SQL_UNITES = `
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
         COUNT(e.num_lit)::int                                                     AS lits,
         (COUNT(*) FILTER (WHERE e.occupe AND NOT e.lit_hors_service))::int      AS occupes,
         (COUNT(*) FILTER (WHERE NOT e.occupe AND NOT e.lit_hors_service))::int  AS libres,
         (COUNT(*) FILTER (WHERE e.lit_hors_service))::int                       AS "horsService",
         COUNT(DISTINCT e.num_chambre)::int                                        AS chambres
    FROM UNITE u
    JOIN PERSONNEL pe     ON pe.matricule = u.matricule_responsable
    LEFT JOIN etat_lit e  ON e.code_unite = u.code_unite
   WHERE ($1::varchar IS NULL OR u.code_unite = $1)
   GROUP BY u.code_unite, pe.matricule
   ORDER BY u.libelle_unite`;

// Lits d'une unité avec leur occupant éventuel (séjour en cours).
const SQL_LITS = `
  SELECT l.num_lit          AS numero,
         l.num_chambre      AS chambre,
         l.type_lit         AS type,
         l.lit_hors_service AS "horsService",
         s.sejour,
         s.prenom,
         s.nom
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
   ORDER BY l.num_chambre, l.num_lit`;

// Responsables désignables : fonction « responsable d'unité », compte
// actif, et qui ne dirigent encore aucune unité (uq_unite_responsable).
const SQL_CANDIDATS = `
  SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
         ua.libelle_unite AS "uniteActuelle"
    FROM PERSONNEL pe
    JOIN FONCTION f       ON f.code_fonction = pe.code_fonction
    LEFT JOIN UNITE ua    ON ua.code_unite = pe.code_unite
   WHERE f.libelle_fonction = $1
     AND pe.compte_actif
     AND NOT EXISTS (SELECT 1 FROM UNITE u WHERE u.matricule_responsable = pe.matricule)
   ORDER BY pe.nom_personnel, pe.prenom_personnel`;

/**
 * Vérifie, dans la transaction, qu'un membre du personnel peut être
 * désigné responsable : bonne fonction, compte actif, aucune autre unité.
 * Verrouille sa ligne jusqu'à la fin de la transaction.
 */
async function verifierResponsable(client, matricule) {
  const { rows } = await client.query(
    `SELECT pe.matricule, pe.prenom_personnel AS prenom, pe.nom_personnel AS nom,
            f.libelle_fonction AS fonction, pe.compte_actif AS actif
       FROM PERSONNEL pe
       JOIN FONCTION f ON f.code_fonction = pe.code_fonction
      WHERE pe.matricule = $1
        FOR UPDATE OF pe`,
    [matricule],
  );
  const p = rows[0];
  if (!p) throw new Refus(400, "Ce membre du personnel n'existe pas.", { responsable: 'Choisissez un responsable dans la liste.' });
  if (p.fonction !== FONCTION_RESPONSABLE) {
    throw new Refus(400, "Seul un membre du personnel dont la fonction est « responsable d'unité » peut être désigné.", {
      responsable: "Cette personne n'est pas responsable d'unité.",
    });
  }
  if (!p.actif) throw new Refus(400, 'Ce compte est désactivé.', { responsable: 'Ce compte est désactivé.' });
  const { rows: dirige } = await client.query('SELECT libelle_unite AS libelle FROM UNITE WHERE matricule_responsable = $1', [
    matricule,
  ]);
  if (dirige.length) {
    throw new Refus(409, `${p.prenom} ${p.nom} dirige déjà l'unité ${dirige[0].libelle}.`, {
      responsable: `Dirige déjà ${dirige[0].libelle}.`,
    });
  }
  return p;
}

/** Libellé déjà porté par une autre unité (aucune contrainte dans le schéma). */
async function libelleDejaPris(executeur, libelle, saufCode = null) {
  const { rows } = await executeur.query(
    'SELECT 1 FROM UNITE WHERE lower(libelle_unite) = lower($1) AND ($2::varchar IS NULL OR code_unite <> $2)',
    [libelle, saufCode],
  );
  return rows.length > 0;
}

async function enTransaction(travail) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await travail(client);
    await client.query('COMMIT');
    return r;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------
// Lecture
// ---------------------------------------------------------------------
routeur.get('/unites', async (req, res, next) => {
  try {
    res.json({ unites: await requete(SQL_UNITES, [null]) });
  } catch (err) {
    next(err);
  }
});

routeur.get('/unites/responsables', async (req, res, next) => {
  try {
    res.json({ candidats: await requete(SQL_CANDIDATS, [FONCTION_RESPONSABLE]) });
  } catch (err) {
    next(err);
  }
});

routeur.get('/unites/:code', async (req, res, next) => {
  try {
    const unite = await premiereLigne(SQL_UNITES, [req.params.code]);
    if (!unite) return res.status(404).json({ message: "Cette unité n'existe pas." });
    res.json({ unite, lits: await requete(SQL_LITS, [req.params.code]) });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------
// Créer une unité. Ordre imposé par les clés croisées :
//   1. le responsable existe déjà, éventuellement sans unité ;
//   2. l'unité le désigne (INSERT UNITE) ;
//   3. on le rattache (UPDATE PERSONNEL SET code_unite).
// ---------------------------------------------------------------------
routeur.post('/unites', async (req, res, next) => {
  try {
    const { valeurs: v, erreurs } = validerUnite(req.body, { creation: true });
    if (Object.keys(erreurs).length) throw new Refus(400, 'Vérifiez les champs signalés.', erreurs);

    const cree = await enTransaction(async (client) => {
      if (await libelleDejaPris(client, v.libelle)) {
        throw new Refus(409, `Une unité s'appelle déjà « ${v.libelle} ».`, { libelle: 'Ce nom est déjà pris.' });
      }
      const resp = await verifierResponsable(client, v.responsable);
      const { rows } = await client.query(
        `INSERT INTO UNITE (code_unite, libelle_unite, batiment, etage, telephone_unite, matricule_responsable)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code_unite) DO NOTHING
         RETURNING code_unite AS code`,
        [v.code, v.libelle, v.batiment, v.etage, v.telephone, resp.matricule],
      );
      if (!rows.length) throw new Refus(409, `Le code ${v.code} est déjà pris.`, { code: 'Ce code est déjà pris.' });
      await client.query('UPDATE PERSONNEL SET code_unite = $1 WHERE matricule = $2', [v.code, resp.matricule]);
      return { code: v.code, resp };
    });
    res.status(201).json({
      message: `L'unité ${v.libelle} est créée, sous la responsabilité de ${cree.resp.prenom} ${cree.resp.nom}. Ajoutez-lui des lits.`,
      code: cree.code,
    });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Ce code ou ce responsable vient d’être pris. Rechargez la page.' });
    repondreRefus(res, err, next);
  }
});

// Modifier l'unité (le code, clé primaire, ne change pas).
routeur.patch('/unites/:code', async (req, res, next) => {
  try {
    const { valeurs: v, erreurs } = validerUnite(req.body);
    if (Object.keys(erreurs).length) throw new Refus(400, 'Vérifiez les champs signalés.', erreurs);
    if (await libelleDejaPris(pool, v.libelle, req.params.code)) {
      throw new Refus(409, `Une autre unité s'appelle déjà « ${v.libelle} ».`, { libelle: 'Ce nom est déjà pris.' });
    }
    const ligne = await premiereLigne(
      `UPDATE UNITE SET libelle_unite = $2, batiment = $3, etage = $4, telephone_unite = $5
        WHERE code_unite = $1
        RETURNING code_unite AS code`,
      [req.params.code, v.libelle, v.batiment, v.etage, v.telephone],
    );
    if (!ligne) throw new Refus(404, "Cette unité n'existe pas.");
    res.json({ message: `L'unité ${v.libelle} est enregistrée.` });
  } catch (err) {
    repondreRefus(res, err, next);
  }
});

// Changer de responsable : on remplace, on ne vide jamais (la colonne est
// obligatoire). L'ancien responsable reste rattaché à l'unité comme membre
// du personnel ; il redevient désignable ailleurs.
routeur.put('/unites/:code/responsable', async (req, res, next) => {
  try {
    const matricule = typeof req.body?.matricule === 'string' ? req.body.matricule.trim() : '';
    if (!matricule) throw new Refus(400, 'Choisissez le nouveau responsable.', { responsable: 'Choisissez le nouveau responsable.' });

    const r = await enTransaction(async (client) => {
      const { rows } = await client.query(
        `SELECT u.libelle_unite AS libelle, u.matricule_responsable AS actuel
           FROM UNITE u WHERE u.code_unite = $1 FOR UPDATE`,
        [req.params.code],
      );
      const unite = rows[0];
      if (!unite) throw new Refus(404, "Cette unité n'existe pas.");
      if (unite.actuel === matricule) throw new Refus(400, 'Cette personne est déjà responsable de cette unité.');
      const resp = await verifierResponsable(client, matricule);
      await client.query('UPDATE UNITE SET matricule_responsable = $2 WHERE code_unite = $1', [req.params.code, matricule]);
      await client.query('UPDATE PERSONNEL SET code_unite = $1 WHERE matricule = $2', [req.params.code, matricule]);
      return { unite, resp };
    });
    res.json({ message: `${r.resp.prenom} ${r.resp.nom} est désormais responsable de l'unité ${r.unite.libelle}.` });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Cette personne vient d’être désignée ailleurs. Rechargez la page.' });
    repondreRefus(res, err, next);
  }
});

// ---------------------------------------------------------------------
// Lits
// ---------------------------------------------------------------------
routeur.post('/unites/:code/lits', async (req, res, next) => {
  try {
    const { valeurs: v, erreurs } = validerLit(req.body);
    if (Object.keys(erreurs).length) throw new Refus(400, 'Vérifiez les champs signalés.', erreurs);
    const unite = await premiereLigne('SELECT libelle_unite AS libelle FROM UNITE WHERE code_unite = $1', [req.params.code]);
    if (!unite) throw new Refus(404, "Cette unité n'existe pas.");

    // Unicité du numéro dans l'unité : c'est la clé (code_unite, num_lit).
    // ON CONFLICT la vérifie au moment de l'écriture, sans course possible.
    const ligne = await premiereLigne(
      `INSERT INTO LIT (code_unite, num_lit, type_lit, num_chambre, lit_hors_service)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (code_unite, num_lit) DO NOTHING
       RETURNING num_lit AS numero`,
      [req.params.code, v.numero, v.type, v.chambre, !v.disponible],
    );
    if (!ligne) {
      throw new Refus(409, `Le lit ${v.numero} existe déjà dans l'unité ${unite.libelle}.`, {
        numero: 'Ce numéro est déjà pris dans cette unité.',
      });
    }
    res.status(201).json({
      message: v.disponible ? `Le lit ${v.numero} est créé et disponible.` : `Le lit ${v.numero} est créé, hors service.`,
      numero: ligne.numero,
    });
  } catch (err) {
    repondreRefus(res, err, next);
  }
});

routeur.patch('/unites/:code/lits/:lit', async (req, res, next) => {
  try {
    const horsService = req.body?.horsService;
    if (typeof horsService !== 'boolean') throw new Refus(400, 'Requête invalide.');
    const etat = await basculerHorsService(req.params.code, req.params.lit, horsService);
    if (etat === 'introuvable') throw new Refus(404, MESSAGES_BASCULE.introuvable);
    if (etat === 'occupe') throw new Refus(409, MESSAGES_BASCULE.occupe);
    res.json({
      message: horsService
        ? `Le lit ${req.params.lit} est hors service : il n'est plus proposé à l'affectation.`
        : `Le lit ${req.params.lit} est remis en service.`,
    });
  } catch (err) {
    repondreRefus(res, err, next);
  }
});

export default routeur;
