import { Router } from 'express';
import { pool, premiereLigne, requete } from '../db.js';
import { exigerRole } from '../auth.js';
import { texte } from '../patient.js';
import { ETATS, PAR_PAGE, REFERENTIELS, majuscule, validerEntree } from '../../../commun/referentiels.js';

// Listes de référence (administrateur) : un seul routeur pour les quatre
// tables, piloté par commun/referentiels.js. Seuls les identifiants SQL
// écrits dans cette configuration entrent dans le texte des requêtes ; les
// valeurs saisies passent toujours en paramètres. Requêtes commentées dans
// database/requetes_referentiels.sql.
// Aucune route de suppression : on désactive (colonne actif_*).

const routeur = Router();
routeur.use('/referentiels', exigerRole('administrateur'));

const ACCENTS = ["'àâäéèêëîïôöùûüçœ'", "'aaaeeeeiioouuuco'"];
const sansAccents = (expr) => `translate(lower(${expr}), ${ACCENTS[0]}, ${ACCENTS[1]})`;
/** Neutralise les jokers de LIKE dans un texte saisi. */
const motif = (q) => q.replace(/[\\%_]/g, (c) => `\\${c}`);

class Refus extends Error {
  constructor(statut, message, erreurs = null) {
    super(message);
    this.statut = statut;
    this.erreurs = erreurs;
  }
}

function configuration(id) {
  const cfg = Object.hasOwn(REFERENTIELS, id) ? REFERENTIELS[id] : null;
  if (!cfg) throw new Refus(404, "Cette liste n'existe pas.");
  return cfg;
}

/** Colonnes lues pour une ligne : code, état, colonnes du tableau, champs. */
function selection(cfg) {
  const vus = new Set(['code', 'actif']);
  const parties = [`${cfg.cle} AS code`, `${cfg.actif} AS actif`];
  for (const c of [...cfg.colonnes, ...cfg.champs]) {
    if (vus.has(c.champ)) continue;
    vus.add(c.champ);
    parties.push(`${c.sql} AS "${c.champ}"`);
  }
  return parties.join(', ');
}

/** WHERE commun au comptage et à la page : recherche + état. */
function filtres(cfg, { q, etat }) {
  const conditions = [];
  const params = [];
  if (q) {
    params.push(motif(q));
    conditions.push(`${sansAccents(cfg.recherche)} LIKE '%' || ${sansAccents(`$${params.length}`)} || '%'`);
  }
  if (etat === 'actifs') conditions.push(cfg.actif);
  if (etat === 'desactives') conditions.push(`NOT ${cfg.actif}`);
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

function erreur(res, next, err) {
  if (err instanceof Refus) return res.status(err.statut).json({ message: err.message, erreurs: err.erreurs });
  if (err?.code === '23514') return res.status(400).json({ message: 'Une valeur est refusée par la base. Rien n’a été enregistré.' });
  return next(err);
}

// ---------------------------------------------------------------------
// Les quatre listes et leurs comptes (navigation de gauche)
// ---------------------------------------------------------------------
routeur.get('/referentiels', async (req, res, next) => {
  try {
    const parties = Object.entries(REFERENTIELS).map(
      ([id, cfg]) =>
        `SELECT '${id}' AS id, COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE NOT ${cfg.actif}))::int AS desactives FROM ${cfg.table}`,
    );
    const lignes = await requete(parties.join('\nUNION ALL\n'));
    res.json({ listes: Object.fromEntries(lignes.map((l) => [l.id, { total: l.total, desactives: l.desactives }])) });
  } catch (err) {
    erreur(res, next, err);
  }
});

// ---------------------------------------------------------------------
// Une page de la liste : recherche, état, tri, pagination côté serveur
// ---------------------------------------------------------------------
routeur.get('/referentiels/:liste', async (req, res, next) => {
  try {
    const cfg = configuration(req.params.liste);
    const q = texte(req.query.q).slice(0, 60);
    const etat = Object.hasOwn(ETATS, req.query.etat) ? req.query.etat : 'tous';
    // Tri : uniquement une colonne déclarée triable (jamais un nom reçu tel quel).
    const colonneTri = cfg.colonnes.find((c) => c.triable && c.champ === req.query.tri) ?? cfg.colonnes.find((c) => c.champ === cfg.triDefaut.champ);
    const sens = req.query.sens === 'desc' ? 'DESC' : req.query.sens === 'asc' ? 'ASC' : cfg.triDefaut.sens.toUpperCase();

    const { where, params } = filtres(cfg, { q, etat });
    const compte = await premiereLigne(
      `SELECT COUNT(*)::int AS total, (COUNT(*) FILTER (WHERE NOT ${cfg.actif}))::int AS desactives FROM ${cfg.table}`,
    );
    const { total } = await premiereLigne(`SELECT COUNT(*)::int AS total FROM ${cfg.table} ${where}`, params);
    const pages = Math.max(1, Math.ceil(total / PAR_PAGE));
    const page = Math.min(Math.max(1, Number.parseInt(req.query.page, 10) || 1), pages);

    // Tri stable : à libellé égal, la clé départage (sinon une ligne
    // pourrait apparaître sur deux pages).
    const lignes = await requete(
      `SELECT ${selection(cfg)}
         FROM ${cfg.table}
         ${where}
        ORDER BY ${colonneTri.sql} ${sens}, ${cfg.cle} ${sens}
        LIMIT ${PAR_PAGE} OFFSET $${params.length + 1}`,
      [...params, (page - 1) * PAR_PAGE],
    );
    res.json({
      lignes,
      total,
      page,
      pages,
      parPage: PAR_PAGE,
      tri: colonneTri.champ,
      sens: sens.toLowerCase(),
      compte,
    });
  } catch (err) {
    erreur(res, next, err);
  }
});

// ---------------------------------------------------------------------
// Une entrée et le nombre de fois où elle est déjà utilisée
// ---------------------------------------------------------------------
async function lireEntree(cfg, code) {
  const sql = `SELECT ${selection(cfg)} FROM ${cfg.table} WHERE ${cfg.cle} = $1`;
  const entree = await premiereLigne(sql, [code]);
  if (!entree) throw new Refus(404, "Cette entrée n'existe plus. Rechargez la liste.");
  const { n } = await premiereLigne(
    `SELECT COUNT(${cfg.usage.compter ?? '*'})::int AS n FROM ${cfg.usage.table} WHERE ${cfg.usage.colonne} = $1`,
    [code],
  );
  return { entree, usage: n };
}

routeur.get('/referentiels/:liste/:code', async (req, res, next) => {
  try {
    const cfg = configuration(req.params.liste);
    res.json(await lireEntree(cfg, req.params.code));
  } catch (err) {
    erreur(res, next, err);
  }
});

// ---------------------------------------------------------------------
// Ajout : code saisi (INSEE) ou attribué ici, jamais par le navigateur
// ---------------------------------------------------------------------
async function codeLibre(client, cfg, valeurs) {
  const base = cfg.code.base(valeurs).slice(0, cfg.code.max);
  const { rows } = await client.query(`SELECT ${cfg.cle} AS c FROM ${cfg.table} WHERE ${cfg.cle} LIKE $1 || '%'`, [motif(base)]);
  const pris = new Set(rows.map((r) => r.c));
  if (!pris.has(base)) return base;
  for (let i = 2; ; i++) {
    const suffixe = String(i);
    const candidat = base.slice(0, cfg.code.max - suffixe.length) + suffixe;
    if (!pris.has(candidat)) return candidat;
  }
}

function refusUnicite(cfg, err) {
  const u = err?.code === '23505' && cfg.uniques?.[err.constraint];
  return u ? new Refus(409, u[1], { [u[0]]: u[1] }) : null;
}

routeur.post('/referentiels/:liste', async (req, res, next) => {
  try {
    const cfg = configuration(req.params.liste);
    if (!cfg.ajout) throw new Refus(403, cfg.verrou);
    const { valeurs, erreurs } = validerEntree(cfg, req.body?.valeurs, { creation: true });
    if (Object.keys(erreurs).length) throw new Refus(400, 'Vérifiez les champs signalés.', erreurs);
    const actif = req.body?.actif !== false;

    const champs = cfg.champs.filter((c) => c.modifiable !== false);
    let code;
    for (let essai = 1; ; essai++) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        code = cfg.code.saisi ? valeurs.code : await codeLibre(client, cfg, valeurs);
        const colonnes = [cfg.cle, ...champs.map((c) => c.sql), cfg.actif];
        const params = [code, ...champs.map((c) => valeurs[c.champ]), actif];
        await client.query(
          `INSERT INTO ${cfg.table} (${colonnes.join(', ')}) VALUES (${params.map((_, i) => `$${i + 1}`).join(', ')})`,
          params,
        );
        await client.query('COMMIT');
        break;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        // Deux ajouts simultanés ont visé le même code généré : on recommence.
        const pk = err?.code === '23505' && err.constraint === `pk_${cfg.table.toLowerCase()}`;
        if (pk && cfg.code.genere && essai < 3) continue;
        throw refusUnicite(cfg, err) ?? err;
      } finally {
        client.release();
      }
    }
    const { entree, usage } = await lireEntree(cfg, code);
    res.status(201).json({ message: `${majuscule(cfg.nom.un)} ajouté${cfg.nom.feminin ? 'e' : ''}.`, entree, usage });
  } catch (err) {
    erreur(res, next, err);
  }
});

// ---------------------------------------------------------------------
// Modification : champs modifiables et état actif ; le code ne bouge pas
// ---------------------------------------------------------------------
routeur.patch('/referentiels/:liste/:code', async (req, res, next) => {
  try {
    const cfg = configuration(req.params.liste);
    const { valeurs, erreurs } = validerEntree(cfg, req.body?.valeurs, { creation: false });
    if (Object.keys(erreurs).length) throw new Refus(400, 'Vérifiez les champs signalés.', erreurs);
    if (typeof req.body?.actif !== 'boolean') throw new Refus(400, "Précisez si l'entrée est active.");

    const champs = cfg.champs.filter((c) => c.modifiable !== false);
    const affectations = [...champs.map((c, i) => `${c.sql} = $${i + 2}`), `${cfg.actif} = $${champs.length + 2}`];
    let resultat;
    try {
      resultat = await pool.query(
        `UPDATE ${cfg.table} SET ${affectations.join(', ')} WHERE ${cfg.cle} = $1`,
        [req.params.code, ...champs.map((c) => valeurs[c.champ]), req.body.actif],
      );
    } catch (err) {
      throw refusUnicite(cfg, err) ?? err;
    }
    if (!resultat.rowCount) throw new Refus(404, "Cette entrée n'existe plus. Rechargez la liste.");
    const { entree, usage } = await lireEntree(cfg, req.params.code);
    res.json({ message: `${majuscule(cfg.nom.un)} enregistré${cfg.nom.feminin ? 'e' : ''}.`, entree, usage });
  } catch (err) {
    erreur(res, next, err);
  }
});

export default routeur;
