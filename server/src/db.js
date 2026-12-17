import pg from 'pg';
import { BASE } from './config.js';

// Les colonnes DATE restent des chaînes « AAAA-MM-JJ » : pas de conversion
// en objet Date JavaScript, qui décalerait les jours selon le fuseau.
pg.types.setTypeParser(pg.types.builtins.DATE, (valeur) => valeur);
// COUNT et SUM renvoient des bigint : on les veut en nombres.
pg.types.setTypeParser(pg.types.builtins.INT8, (valeur) => Number.parseInt(valeur, 10));

export const pool = new pg.Pool(BASE);

/**
 * Point d'entrée unique pour toutes les requêtes de l'application.
 * Les valeurs passent toujours en paramètres ($1, $2…), jamais
 * concaténées dans le texte SQL.
 */
export async function requete(texte, parametres = []) {
  const { rows } = await pool.query(texte, parametres);
  return rows;
}

export async function premiereLigne(texte, parametres = []) {
  const lignes = await requete(texte, parametres);
  return lignes[0] ?? null;
}
